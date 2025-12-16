import { GoogleGenAI, Modality, Part } from "@google/genai";
import { AspectRatio } from "../types";

const getAiClient = () => {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable is not set.");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// Utility to convert a File object to a GoogleGenerativeAI.Part object.
export async function fileToGenerativePart(file: File): Promise<Part> {
    const base64EncodedDataPromise = new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.readAsDataURL(file);
    });
    return {
      inlineData: { data: await base64EncodedDataPromise, mimeType: file.type },
    };
}


/**
 * Generates an image using the imagen-4.0 model.
 * @param prompt The text prompt describing the image to generate.
 * @returns A promise that resolves to an array of base64 encoded image URLs.
 */
export async function generateImage(prompt: string): Promise<string[]> {
  const ai = getAiClient();
  const response = await ai.models.generateImages({
    model: 'imagen-4.0-generate-001',
    prompt: prompt,
    config: {
      numberOfImages: 1,
      outputMimeType: 'image/png',
    },
  });

  return response.generatedImages.map(img => `data:image/png;base64,${img.image.imageBytes}`);
}

/**
 * Edits an image based on a text prompt using the gemini-2.5-flash-image model.
 * @param imagePart The image to edit as a GenerativePart.
 * @param prompt The text prompt describing the edits.
 * @returns A promise that resolves to a base64 encoded image URL.
 */
export async function editImage(imagePart: Part, prompt: string): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [imagePart, { text: prompt }],
    },
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData?.data) {
      const base64ImageBytes = part.inlineData.data;
      const mimeType = part.inlineData.mimeType || 'image/png';
      return `data:${mimeType};base64,${base64ImageBytes}`;
    }
  }
  
  throw new Error('No image was generated in the response.');
}

/**
 * Edits an image based on a prompt and an inspiration image.
 * @param originalImagePart The image to edit.
 * @param referenceImagePart The image to take inspiration from.
 * @param prompt The text prompt describing the edits.
 * @returns A promise that resolves to a base64 encoded image URL.
 */
export async function inspireImage(originalImagePart: Part, referenceImagePart: Part, prompt: string): Promise<string> {
  const ai = getAiClient();

  const finalPrompt = `Apply the style of the second image (style reference) to the first image (original), following these instructions: ${prompt || 'Blend the style of the reference image into the original.'}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      // Interleaving text and image parts provides better context to the model.
      parts: [
        { text: "This is the original image to be edited:" },
        originalImagePart,
        { text: "This is the style reference image:" },
        referenceImagePart,
        { text: finalPrompt },
      ],
    },
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData?.data) {
      const base64ImageBytes = part.inlineData.data;
      const mimeType = part.inlineData.mimeType || 'image/png';
      return `data:${mimeType};base64,${base64ImageBytes}`;
    }
  }
  
  throw new Error('No image was generated in the response.');
}


/**
 * Generates a video from a starting image and an optional prompt using the Veo model.
 * @param imagePart The starting image for the video.
 * @param prompt An optional text prompt to guide the video generation.
 * @param aspectRatio The desired aspect ratio of the video.
 * @returns A promise that resolves to a URL for the generated video blob.
 */
export async function generateVideo(imagePart: Part, prompt: string, aspectRatio: AspectRatio): Promise<string> {
    const ai = getAiClient(); // IMPORTANT: Instantiate client right before use for Veo
    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: prompt || 'Animate this image with subtle, beautiful motion.',
      image: {
        imageBytes: imagePart.inlineData.data,
        mimeType: imagePart.inlineData.mimeType,
      },
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: aspectRatio,
      }
    });

    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 10000));
      operation = await ai.operations.getVideosOperation({operation: operation});
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;

    if (!downloadLink) {
        throw new Error('Video generation finished, but no download link was provided.');
    }

    const videoResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
    if (!videoResponse.ok) {
        throw new Error(`Failed to fetch video file: ${videoResponse.statusText}`);
    }

    const videoBlob = await videoResponse.blob();
    return URL.createObjectURL(videoBlob);
}