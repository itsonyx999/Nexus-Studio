import React, { useState, useEffect, useCallback } from 'react';
import { generateVideo, fileToGenerativePart } from '../services/geminiService';
import { AspectRatio } from '../types';
import ImageUpload from './ImageUpload';
import Spinner from './Spinner';

const LOADING_MESSAGES = [
    "Warming up the digital director's chair...",
    "Choreographing pixels into motion...",
    "Rendering your cinematic vision...",
    "This can take a few minutes, good things come to those who wait!",
    "Finalizing the cut, adding the polish...",
];

const VideoGenerator: React.FC = () => {
  const [image, setImage] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [apiKeySelected, setApiKeySelected] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState(LOADING_MESSAGES[0]);

  const checkApiKey = useCallback(async () => {
    try {
      if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
        setApiKeySelected(true);
      } else {
        setApiKeySelected(false);
      }
    } catch (e) {
      console.error("Error checking API key:", e);
      setApiKeySelected(false);
    }
  }, []);

  useEffect(() => {
    checkApiKey();
  }, [checkApiKey]);

  // Fix: The 'NodeJS' type is not available in the browser.
  // Replaced with a safer useEffect implementation that correctly handles the interval.
  useEffect(() => {
    if (!isLoading) {
      return;
    }
    const interval = setInterval(() => {
      setLoadingMessage(prev => {
        const currentIndex = LOADING_MESSAGES.indexOf(prev);
        const nextIndex = (currentIndex + 1) % LOADING_MESSAGES.length;
        return LOADING_MESSAGES[nextIndex];
      });
    }, 4000);
    return () => clearInterval(interval);
  }, [isLoading]);


  const handleSelectKey = async () => {
    try {
      if (window.aistudio) {
        await window.aistudio.openSelectKey();
        // Assume success and update UI immediately to avoid race conditions
        setApiKeySelected(true);
      }
    } catch (e) {
      console.error("Could not open API key dialog", e);
      setError("Failed to open API key selection. Please try again.");
    }
  };

  const handleImageUpload = (file: File) => {
    setImage(file);
    setImageUrl(URL.createObjectURL(file));
    setVideoUrl(null);
    setError(null);
  };

  const handleGenerate = async () => {
    if (!image) {
      setError('Please upload a starting image for the video.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setVideoUrl(null);
    setLoadingMessage(LOADING_MESSAGES[0]);

    try {
      const imagePart = await fileToGenerativePart(image);
      const resultVideoUrl = await generateVideo(imagePart, prompt, aspectRatio);
      setVideoUrl(resultVideoUrl);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(errorMessage);
      if (errorMessage.includes("Requested entity was not found.")) {
          setError("Your API key is invalid. Please select a valid key.");
          setApiKeySelected(false);
      }
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!apiKeySelected) {
    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg text-center">
            <h2 className="text-2xl font-bold text-white mb-4">API Key Required</h2>
            <p className="text-gray-400 mb-6">Video generation with Veo requires a Google AI API key. Please select a key to continue.</p>
            <p className="text-sm text-gray-500 mb-6">Make sure you have billing enabled for your project. <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">Learn more about billing</a>.</p>
            {error && <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-md mb-4">{error}</div>}
            <button onClick={handleSelectKey} className="bg-indigo-600 text-white font-bold py-3 px-6 rounded-md hover:bg-indigo-700">
                Select API Key
            </button>
        </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg">
        <h2 className="text-2xl font-bold text-white mb-4">Video Generation</h2>
        <p className="text-gray-400 mb-6">Upload a starting image, describe the motion, and watch it come to life.</p>
        
        {!image && <ImageUpload onImageUpload={handleImageUpload} />}
        
        {image && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <img src={imageUrl!} alt="Starting frame" className="rounded-lg w-full h-auto object-contain" />
                <div className="space-y-4">
                    <div>
                        <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">Prompt (optional)</label>
                        <textarea
                          id="prompt"
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder="e.g., The camera slowly zooms out, revealing a bustling cityscape at night."
                          className="w-full bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition resize-none"
                          rows={4}
                          disabled={isLoading}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Aspect Ratio</label>
                        <div className="flex gap-4">
                            {(['16:9', '9:16'] as AspectRatio[]).map(ratio => (
                                <button key={ratio} onClick={() => setAspectRatio(ratio)} disabled={isLoading}
                                className={`px-4 py-2 rounded-md font-semibold transition ${aspectRatio === ratio ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}>
                                    {ratio === '16:9' ? 'Landscape (16:9)' : 'Portrait (9:16)'}
                                </button>
                            ))}
                        </div>
                    </div>
                    <button
                      onClick={handleGenerate}
                      disabled={isLoading || !image}
                      className="w-full bg-indigo-600 text-white font-bold py-3 px-6 rounded-md hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center mt-4"
                    >
                      {isLoading ? <Spinner /> : 'Generate Video'}
                    </button>
                </div>
            </div>
          </div>
        )}
      </div>

      {error && <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-md">{error}</div>}

      {isLoading && (
        <div className="text-center p-6 bg-gray-800 border border-gray-700 rounded-lg">
          <Spinner />
          <p className="mt-4 text-gray-400 animate-pulse">{loadingMessage}</p>
        </div>
      )}

      {videoUrl && (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
           <h3 className="text-xl font-semibold mb-4 text-white">Generated Video</h3>
           <video src={videoUrl} controls autoPlay loop className="rounded-md w-full max-w-2xl mx-auto" />
        </div>
      )}
    </div>
  );
};

export default VideoGenerator;