
import React, { useState } from 'react';
import { generateImage } from '../services/geminiService';
import Spinner from './Spinner';
import { MagicIcon } from './icons/MagicIcon';

interface ImageGeneratorProps {
  onEditImage?: (file: File) => void;
}

const ImageGenerator: React.FC<ImageGeneratorProps> = ({ onEditImage }) => {
  const [prompt, setPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setGeneratedImages([]);
    try {
      const images = await generateImage(prompt);
      setGeneratedImages(images);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const dataURLtoFile = (dataurl: string, filename: string) => {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  };

  const handleEditClick = (imgSrc: string, index: number) => {
    if (onEditImage) {
      const file = dataURLtoFile(imgSrc, `generated-image-${index + 1}.png`);
      onEditImage(file);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg">
        <h2 className="text-2xl font-bold text-white mb-4">Image Generation</h2>
        <p className="text-gray-400 mb-6">Describe the image you want to create. Be as specific as you can for the best results.</p>
        
        <div className="flex flex-col sm:flex-row gap-4">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., A cinematic shot of a raccoon astronaut, adrift in space, looking at Earth."
            className="flex-grow bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition resize-none"
            rows={3}
            disabled={isLoading}
          />
          <button
            onClick={handleGenerate}
            disabled={isLoading || !prompt}
            className="bg-indigo-600 text-white font-bold py-3 px-6 rounded-md hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center"
          >
            {isLoading ? <Spinner /> : 'Generate'}
          </button>
        </div>
      </div>

      {error && <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-md">{error}</div>}

      {isLoading && (
        <div className="text-center p-6 bg-gray-800 rounded-lg">
          <Spinner />
          <p className="mt-4 text-gray-400">Generating your masterpiece... please wait.</p>
        </div>
      )}

      {generatedImages.length > 0 && (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
           <h3 className="text-xl font-semibold mb-4 text-white">Result</h3>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {generatedImages.map((imgSrc, index) => (
              <div key={index} className="relative group rounded-md overflow-hidden">
                <img src={imgSrc} alt={`Generated image ${index + 1}`} className="w-full h-auto object-cover"/>
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <button 
                    onClick={() => handleEditClick(imgSrc, index)}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-full font-bold flex items-center gap-2 transform translate-y-2 group-hover:translate-y-0 transition-all shadow-lg hover:bg-indigo-700"
                  >
                    <MagicIcon /> Edit Image
                  </button>
                </div>
              </div>
            ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default ImageGenerator;
