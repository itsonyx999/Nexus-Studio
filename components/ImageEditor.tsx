
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { editImage, inspireImage, fileToGenerativePart } from '../services/geminiService';
import ImageUpload from './ImageUpload';
import Spinner from './Spinner';
import { MagicIcon } from './icons/MagicIcon';
import { BackgroundIcon } from './icons/BackgroundIcon';
import { ExpandIcon } from './icons/ExpandIcon';
import { UpscaleIcon } from './icons/UpscaleIcon';
import { ApplyIcon } from './icons/ApplyIcon';
import { DownloadIcon } from './icons/DownloadIcon';
import { ResetIcon } from './icons/ResetIcon';
import { TuneIcon } from './icons/TuneIcon';
import { InspirationIcon } from './icons/InspirationIcon';
import { UtilityIcon } from './icons/UtilityIcon';
import { ExportIcon } from './icons/ExportIcon';


type Tool = 'prompt' | 'background' | 'expand' | 'upscale' | 'tune' | 'inspiration' | 'utility';
type HistoryItem = { file: File; url: string };
type CompressionMethod = 'jpeg' | 'png' | 'webp';
type UtilityTab = 'transform' | 'pixelize' | 'adjustments' | 'compression';
type ResampleMethod = 'pixelated' | 'smooth';
type PixelShape = 'square' | 'circle' | 'diamond' | 'heart' | 'scanline';
type ExportFormat = 'png' | 'jpg' | 'webp' | 'bmp' | 'ico';

const initialTuningState = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  'hue-rotate': 0,
  blur: 0,
  vibrance: 0,
  temperature: 0,
  gamma: 1,
};
type TuningState = typeof initialTuningState;

const defaultUtilitySettings = {
    // Transform
    flipH: false,
    flipV: false,
    rotation: 0,
    
    // Adjustments
    sharpness: 0, sharpnessStrength: 1,
    contrast: 1, contrastStrength: 1,
    saturation: 1, saturationStrength: 1,
    brightness: 1, brightnessStrength: 1,
    // Pixelization
    pixelSize: 1,
    pixelOpacity: 1,
    pixelPalette: 'image',
    pixelShape: 'square' as PixelShape,
    
    smoothing: 0, smoothingStrength: 1,
    blockPoint: 0, blockPointStrength: 1,
    detailAmount: 0, detailAmountStrength: 1,
    hueShift: 0, hueShiftStrength: 1,
    // Compression
    compressionStrength: 8,
    compressionMethod: 'png' as CompressionMethod, // Changed default to PNG to support transparency
    compressionSeed: 0,
};

type UtilityState = typeof defaultUtilitySettings & { width: number, height: number };

const initialUtilityState: UtilityState = {
    ...defaultUtilitySettings,
    width: 512,
    height: 512,
};

const getClosestColor = (r: number, g: number, b: number, palette: number[][]): number[] => {
    let minDist = Infinity;
    let closest = palette[0];
    for (const color of palette) {
        const dist = (r - color[0]) ** 2 + (g - color[1]) ** 2 + (b - color[2]) ** 2;
        if (dist < minDist) {
            minDist = dist;
            closest = color;
        }
    }
    return closest;
};

// Helper to create a simple ICO file from PNG data
// Standard ICO header + 1 Directory Entry pointing to PNG data
const createIcoFromPng = (pngData: Uint8Array, width: number, height: number): Uint8Array => {
    const fileLength = 22 + pngData.length;
    const ico = new Uint8Array(fileLength);
    const view = new DataView(ico.buffer);

    // ICONDIR
    view.setUint16(0, 0, true); // Reserved
    view.setUint16(2, 1, true); // Type (1 = Icon)
    view.setUint16(4, 1, true); // Count (1 image)

    // ICONDIRENTRY
    view.setUint8(6, width >= 256 ? 0 : width);   // Width
    view.setUint8(7, height >= 256 ? 0 : height); // Height
    view.setUint8(8, 0);   // Colors (0 = no palette)
    view.setUint8(9, 0);   // Reserved
    view.setUint16(10, 1, true); // Planes
    view.setUint16(12, 32, true); // BPP
    view.setUint32(14, pngData.length, true); // Size
    view.setUint32(18, 22, true); // Offset (6+16)

    // Image Data
    ico.set(pngData, 22);

    return ico;
};

const createImageForExpansion = (
    sourceImageFile: File, 
    scalePercent: number, 
    targetAspectRatioString: string,
    originalWidth: number,
    originalHeight: number
): Promise<File> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        const reader = new FileReader();
        reader.onload = (e) => {
            if (e.target?.result) {
                img.src = e.target.result as string;
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = reject;

        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return reject(new Error('Could not get canvas context'));
            }

            let targetWidth, targetHeight;

            if (targetAspectRatioString === 'original') {
                targetWidth = originalWidth;
                targetHeight = originalHeight;
            } else {
                const [w, h] = targetAspectRatioString.split(':').map(Number);
                const targetRatio = w / h;
                const originalRatio = originalWidth / originalHeight;

                if (targetRatio > originalRatio) { // Target is wider than original
                    targetHeight = originalHeight;
                    targetWidth = targetHeight * targetRatio;
                } else { // Target is taller or same aspect ratio
                    targetWidth = originalWidth;
                    targetHeight = targetWidth / targetRatio;
                }
            }
            
            canvas.width = Math.round(targetWidth);
            canvas.height = Math.round(targetHeight);
            
            // The image content should be scaled by `scalePercent` relative to its original size
            const scale = scalePercent / 100;
            const scaledContentWidth = originalWidth * scale;
            const scaledContentHeight = originalHeight * scale;

            // Center the scaled-down original image content on the new canvas
            const dx = (canvas.width - scaledContentWidth) / 2;
            const dy = (canvas.height - scaledContentHeight) / 2;

            ctx.drawImage(img, dx, dy, scaledContentWidth, scaledContentHeight);

            canvas.toBlob((blob) => {
                if (!blob) {
                    return reject(new Error('Canvas toBlob failed'));
                }
                const newFile = new File([blob], `expanded-${sourceImageFile.name}`, { type: 'image/png' });
                resolve(newFile);
            }, 'image/png', 1);
        };
        img.onerror = () => reject(new Error('Image failed to load for canvas processing.'));
        
        reader.readAsDataURL(sourceImageFile);
    });
};

interface ImageEditorProps {
    initialImage?: File | null;
    onInitialImageHandled?: () => void;
}

const ImageEditor: React.FC<ImageEditorProps> = ({ initialImage, onInitialImageHandled }) => {
  const [stateInitialImage, setInitialImage] = useState<File | null>(null);
  const [originalImage, setOriginalImage] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [editedImageUrl, setEditedImageUrl] = useState<string | null>(null);
  const [utilityPreviewUrl, setUtilityPreviewUrl] = useState<string | null>(null);
  const [tunePreviewUrl, setTunePreviewUrl] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  
  const [activeTool, setActiveTool] = useState<Tool>('prompt');
  const [prompt, setPrompt] = useState<string>('');
  const [backgroundPrompt, setBackgroundPrompt] = useState<string>('');
  const [tuning, setTuning] = useState<TuningState>(initialTuningState);
  const [utilityState, setUtilityState] = useState<UtilityState>(initialUtilityState);
  const [initialUtilityStateForImage, setInitialUtilityStateForImage] = useState<UtilityState>(initialUtilityState);
  const [expandScale, setExpandScale] = useState<number>(100);
  const [expandAspectRatio, setExpandAspectRatio] = useState<string>('original');
  const [upscaleSettings, setUpscaleSettings] = useState({ width: 512, height: 512, method: 'smooth' as ResampleMethod });
  
  const [inspirationPrompt, setInspirationPrompt] = useState<string>('');
  const [referenceImage, setReferenceImage] = useState<File | null>(null);
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [inspirationStrength, setInspirationStrength] = useState<number>(50);

  const [editHistory, setEditHistory] = useState<HistoryItem[]>([]);
  const [activeHistoryIndex, setActiveHistoryIndex] = useState<number>(-1);
  
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Close export menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toolConfig = {
    prompt: { label: 'AI Prompt', icon: <MagicIcon /> },
    inspiration: { label: 'Take Inspiration', icon: <InspirationIcon /> },
    background: { label: 'AI Background', icon: <BackgroundIcon /> },
    expand: { label: 'Expand Image', icon: <ExpandIcon /> },
    upscale: { label: 'Resize', icon: <UpscaleIcon /> },
    tune: { label: 'Tune Image', icon: <TuneIcon /> },
    utility: { label: 'Utility', icon: <UtilityIcon /> },
  };
  
  const resetForNewImage = useCallback((file: File, url: string) => {
    const img = new Image();
    img.onload = () => {
        const newInitialState: UtilityState = {
            ...defaultUtilitySettings,
            width: img.naturalWidth,
            height: img.naturalHeight,
        };
        setUtilityState(newInitialState);
        setInitialUtilityStateForImage(newInitialState);
        setUpscaleSettings({ width: img.naturalWidth, height: img.naturalHeight, method: 'smooth' });
        URL.revokeObjectURL(img.src);
    };
    img.src = url;

    setEditedImageUrl(null);
    setUtilityPreviewUrl(null);
    setTunePreviewUrl(null);
    setError(null);
    setPrompt('');
    setBackgroundPrompt('');
    setTuning(initialTuningState);
    setExpandScale(100);
    setExpandAspectRatio('original');
    setInspirationPrompt('');
    setReferenceImage(null);
    setReferenceImageUrl(null);
    setInspirationStrength(50);
  }, []);

  const handleImageUpload = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const firstHistoryItem = { file, url };
    
    setInitialImage(file);
    setOriginalImage(file);
    setOriginalImageUrl(url);
    
    resetForNewImage(file, url);
    
    setEditHistory([firstHistoryItem]);
    setActiveHistoryIndex(0);
  }, [resetForNewImage]);

  useEffect(() => {
      if (initialImage) {
          handleImageUpload(initialImage);
          if (onInitialImageHandled) onInitialImageHandled();
      }
  }, [initialImage, handleImageUpload, onInitialImageHandled]);

  const generateUtilityImage = useCallback(async (
    sourceFile: File,
    settings: UtilityState
  ): Promise<string> => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(sourceFile);
      
      try {
          await new Promise<void>((resolve, reject) => {
              img.onload = () => resolve();
              img.onerror = reject;
              img.src = objectUrl;
          });

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error("Could not get canvas context.");
          
          canvas.width = settings.width;
          canvas.height = settings.height;
          
          ctx.save();
          // Clear background for transparency handling
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          
          if (settings.flipH) { ctx.scale(-1, 1); ctx.translate(-canvas.width, 0); }
          if (settings.flipV) { ctx.scale(1, -1); ctx.translate(0, -canvas.height); }
          if (settings.rotation) {
              ctx.translate(canvas.width / 2, canvas.height / 2);
              ctx.rotate(settings.rotation * Math.PI / 180);
              ctx.translate(-canvas.width / 2, -canvas.height / 2);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.restore();

          // 1. Basic Color Adjustments
          let imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          processAdjustments(imageData, settings);
          ctx.putImageData(imageData, 0, 0);

          // 2. Pixelization (Resampling / Shapes) - operates on canvas
          processPixelization(ctx, canvas.width, canvas.height, settings);

          const mimeType = `image/${settings.compressionMethod}`;
          const quality = (100 - settings.compressionStrength) / 100;
          return canvas.toDataURL(mimeType, settings.compressionMethod === 'png' ? undefined : quality);
      } finally {
          URL.revokeObjectURL(objectUrl);
      }
  }, []);

  const generateTunedImage = useCallback(async (
    sourceFile: File,
    settings: TuningState
  ): Promise<string> => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(sourceFile);
    try {
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = reject;
            img.src = objectUrl;
        });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error("Could not get canvas context.");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;

        ctx.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturate}%) grayscale(${settings.grayscale}%) sepia(${settings.sepia}%) invert(${settings.invert}%) hue-rotate(${settings['hue-rotate']}deg) blur(${settings.blur}px)`;
        ctx.drawImage(img, 0, 0);
        
        let imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        runAllTuning(imageData, settings);
        ctx.putImageData(imageData, 0, 0);

        return canvas.toDataURL(sourceFile.type);
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
  }, []);

  useEffect(() => {
    if (activeTool !== 'utility' || !originalImage) {
        setUtilityPreviewUrl(null);
        return;
    }
    const generatePreview = async () => {
        try {
            const dataUrl = await generateUtilityImage(originalImage, utilityState);
            setUtilityPreviewUrl(dataUrl);
        } catch (e) { console.error(e); setError("Could not generate utility preview."); }
    };
    const debounceTimeout = setTimeout(generatePreview, 250);
    return () => clearTimeout(debounceTimeout);
  }, [activeTool, originalImage, utilityState, generateUtilityImage]);

   useEffect(() => {
    if (activeTool !== 'tune' || !originalImage) {
        setTunePreviewUrl(null);
        return;
    }
    const generatePreview = async () => {
        try {
            const dataUrl = await generateTunedImage(originalImage, tuning);
            setTunePreviewUrl(dataUrl);
        } catch (e) { console.error(e); setError("Could not generate tuning preview."); }
    };
    const debounceTimeout = setTimeout(generatePreview, 100);
    return () => clearTimeout(debounceTimeout);
  }, [activeTool, originalImage, tuning, generateTunedImage]);

  const handleReferenceImageUpload = (file: File) => {
    setReferenceImage(file);
    setReferenceImageUrl(URL.createObjectURL(file));
    setError(null);
    setEditedImageUrl(null);
  };

  const handleReset = useCallback(() => {
    if (!stateInitialImage) return;
    const url = URL.createObjectURL(stateInitialImage);
    const firstHistoryItem = { file: stateInitialImage, url };

    setOriginalImage(stateInitialImage);
    setOriginalImageUrl(url);
    
    resetForNewImage(stateInitialImage, url);
    
    setEditHistory([firstHistoryItem]);
    setActiveHistoryIndex(0);
  }, [stateInitialImage, resetForNewImage]);

  const handleHistoryClick = useCallback((index: number) => {
    if (isLoading) return;
    const historyItem = editHistory[index];

    setOriginalImage(historyItem.file);
    setOriginalImageUrl(historyItem.url);
    
    resetForNewImage(historyItem.file, historyItem.url);
    
    setActiveHistoryIndex(index);
  }, [isLoading, editHistory, resetForNewImage]);
  
  const applyNewEdit = useCallback((newFile: File) => {
      const newUrl = URL.createObjectURL(newFile);
      const newHistoryItem = { file: newFile, url: newUrl };
      const truncatedHistory = editHistory.slice(0, activeHistoryIndex + 1);
      const newHistory = [...truncatedHistory, newHistoryItem];

      setEditHistory(newHistory);
      setActiveHistoryIndex(newHistory.length - 1);
      setOriginalImage(newFile);
      setOriginalImageUrl(newUrl);
      
      resetForNewImage(newFile, newUrl);
  }, [activeHistoryIndex, editHistory, resetForNewImage]);


  const handleApply = useCallback(async () => {
    if (isLoading || !originalImage) return;
    setIsLoading(true);
    setError(null);
    try {
        let newFile: File | null = null;
        if (activeTool === 'tune') {
            const dataUrl = await generateTunedImage(originalImage, tuning);
            const blob = await (await fetch(dataUrl)).blob();
            newFile = new File([blob], `tuned-${originalImage.name}`, { type: blob.type });
        } else if (activeTool === 'utility') {
            const dataUrl = await generateUtilityImage(originalImage, utilityState);
            const blob = await (await fetch(dataUrl)).blob();
            // Use correct extension based on method
            const ext = utilityState.compressionMethod === 'jpeg' ? 'jpg' : utilityState.compressionMethod;
            newFile = new File([blob], `utility-${originalImage.name}.${ext}`, { type: blob.type });
        } else if (activeTool === 'upscale') {
            const dataUrl = await resizeImage(originalImage, upscaleSettings.width, upscaleSettings.height, upscaleSettings.method);
            const blob = await (await fetch(dataUrl)).blob();
            newFile = new File([blob], `resized-${originalImage.name}`, { type: blob.type });
        } else { // AI Edits
            if (!editedImageUrl) return;
            const blob = await (await fetch(editedImageUrl)).blob();
            newFile = new File([blob], `edited-${originalImage.name}`, { type: blob.type });
        }

        if(newFile) {
            applyNewEdit(newFile);
        }
    } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to apply changes.");
        console.error(e);
    } finally {
        setIsLoading(false);
    }
  }, [originalImage, applyNewEdit, activeTool, tuning, isLoading, editedImageUrl, generateUtilityImage, utilityState, generateTunedImage, upscaleSettings]);

  const getSourceImageForExport = async (): Promise<{ url: string, filenameBase: string }> => {
    if (!originalImage) throw new Error("No image to export");
    let url: string = originalImageUrl!;
    let filenameBase: string = originalImage.name.split('.')[0];

    if (activeTool === 'tune') {
        url = await generateTunedImage(originalImage, tuning);
        filenameBase = `tuned-${filenameBase}`;
    } else if (activeTool === 'utility') {
        // Force PNG high quality for export conversion base to avoid double compression artifacts
        const tempState = { ...utilityState, compressionMethod: 'png' as CompressionMethod };
        url = await generateUtilityImage(originalImage, tempState);
        filenameBase = `utility-${filenameBase}`;
    } else if (activeTool === 'upscale') {
        url = await resizeImage(originalImage, upscaleSettings.width, upscaleSettings.height, upscaleSettings.method);
        filenameBase = `resized-${filenameBase}`;
    } else if (editedImageUrl) {
        url = editedImageUrl;
        filenameBase = `edited-${filenameBase}`;
    }
    return { url, filenameBase };
  };

  const handleExport = useCallback(async (format?: ExportFormat) => {
    if (!originalImage) return;
    setError(null);
    setShowExportMenu(false);

    const downloadLink = (url: string, filename: string) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    try {
        // If no format specified, use default behavior (Download current preview as is)
        if (!format) {
            const { url, filenameBase } = await getSourceImageForExport();
            // Try to guess extension from URL or default to png
            let ext = 'png';
            if (url.startsWith('data:image/jpeg')) ext = 'jpg';
            if (url.startsWith('data:image/webp')) ext = 'webp';
            downloadLink(url, `${filenameBase}.${ext}`);
            return;
        }

        // Custom Format Export
        const { url: sourceUrl, filenameBase } = await getSourceImageForExport();
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = sourceUrl;
        
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject("Failed to load image for conversion");
        });

        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // ICO Constraints: Resize if too large (optional, but recommended for compatibility)
        if (format === 'ico') {
            if (width > 256 || height > 256) {
                const ratio = width / height;
                if (ratio > 1) { width = 256; height = 256 / ratio; }
                else { height = 256; width = 256 * ratio; }
            }
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error("Canvas context failed");
        
        ctx.drawImage(img, 0, 0, width, height);

        let exportUrl = '';
        if (format === 'ico') {
            // Get PNG data
            const pngBlob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'));
            if (!pngBlob) throw new Error("Failed to generate PNG for ICO");
            
            const reader = new FileReader();
            await new Promise<void>((resolve) => {
                reader.onloadend = () => resolve();
                reader.readAsArrayBuffer(pngBlob);
            });
            const pngData = new Uint8Array(reader.result as ArrayBuffer);
            const icoData = createIcoFromPng(pngData, width, height);
            const icoBlob = new Blob([icoData], { type: 'image/vnd.microsoft.icon' });
            exportUrl = URL.createObjectURL(icoBlob);
        } else {
             // Standard Browser Conversion
            let mime = 'image/png';
            if (format === 'jpg') mime = 'image/jpeg';
            if (format === 'webp') mime = 'image/webp';
            if (format === 'bmp') mime = 'image/bmp';
            
            exportUrl = canvas.toDataURL(mime, 0.9);
        }

        downloadLink(exportUrl, `${filenameBase}.${format}`);

    } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to export image.");
        console.error(e);
    }
  }, [getSourceImageForExport]);

  const handleEdit = async () => {
    if (!originalImage) {
      setError('Please upload an image first.');
      return;
    }
    if (['tune', 'utility', 'upscale'].includes(activeTool)) {
        setError("Use the 'Apply' button to save these changes.");
        return;
    }
    
    setIsLoading(true);
    setError(null);
    setEditedImageUrl(null);

    try {
        let imageForEditing: File = originalImage;
        if (activeTool === 'inspiration') {
            if (!referenceImage) throw new Error('Please upload a reference image for inspiration.');
            let strengthText = '';
            if (inspirationStrength <= 33) strengthText = 'Subtly blend the style, colors, and mood from the reference image.';
            else if (inspirationStrength <= 66) strengthText = 'Clearly blend the style, colors, and mood from the reference image.';
            else strengthText = 'Strongly merge the style, colors, and mood from the reference image into the original image.';
            const finalPrompt = `${inspirationPrompt}. ${strengthText}`;
            const originalPart = await fileToGenerativePart(originalImage);
            const referencePart = await fileToGenerativePart(referenceImage);
            setEditedImageUrl(await inspireImage(originalPart, referencePart, finalPrompt));
        } else {
            let finalPrompt = '';
            switch (activeTool) {
                case 'prompt':
                    finalPrompt = prompt;
                    if (!finalPrompt.trim()) throw new Error('Please provide instructions for the edit.');
                    break;
                case 'background':
                    finalPrompt = `Replace the background with: ${backgroundPrompt}. Keep the foreground subject the same.`;
                    if (!backgroundPrompt.trim()) throw new Error('Please describe the new background.');
                    break;
                case 'expand':
                    // Create the expanded image canvas (transparency around center)
                    imageForEditing = await createImageForExpansion(
                        originalImage, 
                        expandScale, 
                        expandAspectRatio,
                        initialUtilityStateForImage.width,
                        initialUtilityStateForImage.height
                    );
                    
                    const outpaintingInstruction = "The input image contains a central subject surrounded by transparent pixels. Fill these transparent areas with a seamless background extension that matches the style, lighting, and context of the central image. Do not alter the central subject.";
                    finalPrompt = prompt.trim() ? `${outpaintingInstruction} Additional instructions: ${prompt}` : outpaintingInstruction;
                    break;
                default:
                    throw new Error("Invalid tool selected for generation.");
            }
            const imagePart = await fileToGenerativePart(imageForEditing);
            setEditedImageUrl(await editImage(imagePart, finalPrompt));
        }
    } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred during editing.');
        console.error(err);
    } finally {
        setIsLoading(false);
    }
  };
  
  const isTuningChanged = JSON.stringify(tuning) !== JSON.stringify(initialTuningState);
  const isUtilityChanged = JSON.stringify(utilityState) !== JSON.stringify(initialUtilityStateForImage);
  const isUpscaleChanged = originalImage ? (upscaleSettings.width !== initialUtilityStateForImage.width || upscaleSettings.height !== initialUtilityStateForImage.height) : false;
  const showEditedPaneContent = editedImageUrl || tunePreviewUrl || utilityPreviewUrl;

  const getEditedImageSrc = () => {
    if (activeTool === 'tune' && tunePreviewUrl) return tunePreviewUrl;
    if (activeTool === 'utility' && utilityPreviewUrl) return utilityPreviewUrl;
    return editedImageUrl;
  }
  
  const canApply = () => {
    if (isLoading) return false;
    if (activeTool === 'tune' && isTuningChanged) return true;
    if (activeTool === 'utility' && isUtilityChanged) return true;
    if (activeTool === 'upscale' && isUpscaleChanged) return true;
    if (editedImageUrl) return true;
    return false;
  }

  const getAspectRatioStyle = (ratioString: string) => {
    if (!originalImage) return { aspectRatio: '1 / 1' };
    if (ratioString === 'original') {
        return { aspectRatio: `${initialUtilityStateForImage.width} / ${initialUtilityStateForImage.height}` };
    }
    const [w, h] = ratioString.split(':');
    return { aspectRatio: `${w} / ${h}` };
  };

  return (
    <div>
        <style>{`
            .checkered-bg {
                background-image: 
                    linear-gradient(45deg, #1f2937 25%, transparent 25%), 
                    linear-gradient(-45deg, #1f2937 25%, transparent 25%), 
                    linear-gradient(45deg, transparent 75%, #1f2937 75%), 
                    linear-gradient(-45deg, transparent 75%, #1f2937 75%);
                background-size: 20px 20px;
                background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
                background-color: #111827;
            }
        `}</style>
      {!originalImage && (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg">
          <h2 className="text-2xl font-bold text-white mb-4">Image Editor</h2>
          <p className="text-gray-400 mb-6">Upload an image to start editing with a powerful suite of AI and utility tools.</p>
          <ImageUpload onImageUpload={handleImageUpload} />
        </div>
      )}
      
      {originalImage && (
        <div className="flex flex-col md:flex-row gap-6">
          {/* History Sidebar */}
          <div className="w-full md:w-32 bg-gray-800 border border-gray-700 rounded-lg p-3 flex-shrink-0">
              <h3 className="text-lg font-semibold text-white mb-4 text-center">History</h3>
              <div className="flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto md:max-h-[70vh] pb-2">
                  {editHistory.map((item, index) => (
                      <button key={index} onClick={() => handleHistoryClick(index)}
                          className={`rounded-md overflow-hidden border-2 flex-shrink-0 w-24 h-24 md:w-full md:h-auto md:aspect-square transition ${activeHistoryIndex === index ? 'border-indigo-500' : 'border-transparent hover:border-gray-500'}`}
                      >
                          <img src={item.url} alt={`History ${index + 1}`} className="w-full h-full object-cover checkered-bg" />
                      </button>
                  ))}
              </div>
          </div>

          {/* Main Editor */}
          <div className="flex-grow space-y-6">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 shadow-lg">
              <div className="flex flex-wrap gap-2">
                {Object.entries(toolConfig).map(([key, { label, icon }]) => (
                  <button
                    key={key}
                    onClick={() => {
                        setActiveTool(key as Tool);
                        setEditedImageUrl(null);
                    }}
                    disabled={isLoading}
                    className={`flex items-center px-4 py-2 text-sm sm:text-base font-medium rounded-md transition-colors duration-200 disabled:opacity-50 ${
                      activeTool === key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600 hover:text-white'
                    }`}
                  >
                    <span className="mr-2">{icon}</span>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <ToolControls 
                activeTool={activeTool} 
                prompt={prompt}
                setPrompt={setPrompt}
                backgroundPrompt={backgroundPrompt}
                setBackgroundPrompt={setBackgroundPrompt}
                tuning={tuning}
                setTuning={setTuning}
                utilityState={utilityState}
                setUtilityState={setUtilityState}
                expandScale={expandScale}
                setExpandScale={setExpandScale}
                expandAspectRatio={expandAspectRatio}
                setExpandAspectRatio={setExpandAspectRatio}
                upscaleSettings={upscaleSettings}
                setUpscaleSettings={setUpscaleSettings}
                originalImageDimensions={{width: initialUtilityStateForImage.width, height: initialUtilityStateForImage.height}}
                inspirationPrompt={inspirationPrompt}
                setInspirationPrompt={setInspirationPrompt}
                referenceImageUrl={referenceImageUrl}
                handleReferenceImageUpload={handleReferenceImageUpload}
                clearReferenceImage={() => { setReferenceImage(null); setReferenceImageUrl(null); }}
                inspirationStrength={inspirationStrength}
                setInspirationStrength={setInspirationStrength}
                isLoading={isLoading}
                onGenerate={handleEdit}
            />
          
            {error && <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-md">{error}</div>}

            {isLoading && !showEditedPaneContent && (
              <div className="text-center p-6 bg-gray-800 rounded-lg">
                <Spinner />
                <p className="mt-4 text-gray-400">Applying AI magic... this may take a moment.</p>
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xl font-semibold text-white">Original</h3>
                  <button onClick={handleReset} title="Reset to initial image" className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-full transition"><ResetIcon /></button>
                </div>
                <div className="bg-gray-900/50 rounded-md flex items-center justify-center overflow-hidden transition-all duration-300 checkered-bg"
                     style={activeTool === 'expand' ? getAspectRatioStyle(expandAspectRatio) : getAspectRatioStyle('original')}>
                    <img src={originalImageUrl!} alt="Original" 
                         className="max-w-full max-h-full object-contain transition-transform duration-300"
                         style={{ transform: activeTool === 'expand' ? `scale(${expandScale / 100})` : 'scale(1)' }}
                    />
                </div>
              </div>

              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xl font-semibold text-white">Preview</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={handleApply} disabled={!canApply()} title="Use this edit as the new original" className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 disabled:text-gray-600 disabled:bg-transparent disabled:cursor-not-allowed rounded-full transition"><ApplyIcon /></button>
                    
                    {/* Quick Download */}
                    <button onClick={() => handleExport()} disabled={!showEditedPaneContent || isLoading} title="Quick Download" className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 disabled:text-gray-600 disabled:bg-transparent disabled:cursor-not-allowed rounded-full transition"><DownloadIcon /></button>
                    
                    {/* Export As Menu */}
                    <div className="relative" ref={exportMenuRef}>
                        <button 
                            onClick={() => setShowExportMenu(!showExportMenu)} 
                            disabled={!showEditedPaneContent || isLoading} 
                            title="Export As..." 
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 disabled:text-gray-600 disabled:bg-transparent disabled:cursor-not-allowed rounded-full transition"
                        >
                            <ExportIcon />
                        </button>
                        {showExportMenu && (
                            <div className="absolute right-0 mt-2 w-40 bg-gray-800 border border-gray-600 rounded-lg shadow-xl z-50 py-1 overflow-hidden animate-fade-in-down">
                                <div className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-900/50">Export As</div>
                                {(['png', 'jpg', 'webp', 'bmp', 'ico'] as ExportFormat[]).map(fmt => (
                                    <button
                                        key={fmt}
                                        onClick={() => handleExport(fmt)}
                                        className="w-full text-left px-4 py-2 text-sm text-gray-300 hover:bg-indigo-600 hover:text-white transition-colors uppercase flex items-center justify-between group"
                                    >
                                        {fmt}
                                        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-xs"><DownloadIcon /></span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                  </div>
                </div>
                <div className="aspect-square flex items-center justify-center bg-gray-900/50 rounded-md checkered-bg">
                  {showEditedPaneContent ? (
                      <img src={getEditedImageSrc()!} alt="Edited" 
                        className="rounded-md w-full h-full object-contain" />
                  ) : (
                    <div className="text-center p-4">
                        {isLoading && <Spinner/>}
                        <p className="text-gray-500 mt-2">{isLoading ? 'Processing...' : 'Your edit will appear here'}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


const ToolControls: React.FC<{
    activeTool: Tool;
    prompt: string; setPrompt: (p: string) => void;
    backgroundPrompt: string; setBackgroundPrompt: (p: string) => void;
    tuning: TuningState; setTuning: (t: TuningState) => void;
    utilityState: UtilityState; setUtilityState: (u: UtilityState) => void;
    expandScale: number; setExpandScale: (s: number) => void;
    expandAspectRatio: string; setExpandAspectRatio: (r: string) => void;
    upscaleSettings: { width: number; height: number; method: ResampleMethod; };
    setUpscaleSettings: (s: { width: number; height: number; method: ResampleMethod; }) => void;
    originalImageDimensions: { width: number; height: number; };
    inspirationPrompt: string; setInspirationPrompt: (p: string) => void;
    referenceImageUrl: string | null; handleReferenceImageUpload: (file: File) => void;
    clearReferenceImage: () => void;
    inspirationStrength: number; setInspirationStrength: (s: number) => void;
    isLoading: boolean; onGenerate: () => void;
}> = (props) => {
    const { activeTool, prompt, setPrompt, backgroundPrompt, setBackgroundPrompt, 
    tuning, setTuning, utilityState, setUtilityState, expandScale, setExpandScale,
    expandAspectRatio, setExpandAspectRatio,
    upscaleSettings, setUpscaleSettings, originalImageDimensions,
    inspirationPrompt, setInspirationPrompt, referenceImageUrl, handleReferenceImageUpload, clearReferenceImage, inspirationStrength, setInspirationStrength,
    isLoading, onGenerate } = props;
    
    let controlElement: React.ReactNode;
    let showGenerateButton = !['tune', 'utility', 'upscale'].includes(activeTool);
    let showApplyInfo = ['tune', 'utility', 'upscale'].includes(activeTool);

    switch (activeTool) {
      case 'utility':
        return <UtilityControls utilityState={utilityState} setUtilityState={setUtilityState} isLoading={isLoading} />;
      case 'tune':
        const handleSliderChange = (key: keyof TuningState, value: string) => setTuning({ ...tuning, [key]: Number(value) });
        const sliders: { key: keyof TuningState, label: string, min: number, max: number, step: number, unit: string }[] = [
            { key: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, unit: '%' },
            { key: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, unit: '%' },
            { key: 'saturate', label: 'Saturation', min: 0, max: 200, step: 1, unit: '%' },
            { key: 'vibrance', label: 'Vibrance', min: -100, max: 100, step: 1, unit: '' },
            { key: 'temperature', label: 'Temperature', min: -100, max: 100, step: 1, unit: '' },
            { key: 'gamma', label: 'Gamma', min: 0.1, max: 5, step: 0.05, unit: '' },
            { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 1, unit: '%' },
            { key: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, unit: '%' },
            { key: 'invert', label: 'Invert', min: 0, max: 100, step: 1, unit: '%' },
            { key: 'hue-rotate', label: 'Hue', min: 0, max: 360, step: 1, unit: 'deg' },
            { key: 'blur', label: 'Blur', min: 0, max: 20, step: 0.1, unit: 'px' },
        ];
        controlElement = (
            <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
                {sliders.map(({ key, label, min, max, step }) => (
                     <Slider key={key} label={label} value={tuning[key]} onChange={v => handleSliderChange(key, String(v))} min={min} max={max} step={step} />
                ))}
            </div>
        );
        break;
      case 'upscale':
        const handlePreset = (factor: number) => {
            setUpscaleSettings({
                ...upscaleSettings,
                width: Math.round(originalImageDimensions.width * factor),
                height: Math.round(originalImageDimensions.height * factor),
            });
        };
        controlElement = (
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <Input label="Width" type="number" value={upscaleSettings.width} onChange={v => setUpscaleSettings({...upscaleSettings, width: Number(v)})} min={1} />
                    <Input label="Height" type="number" value={upscaleSettings.height} onChange={v => setUpscaleSettings({...upscaleSettings, height: Number(v)})} min={1} />
                </div>
                <Select label="Resampling Method" value={upscaleSettings.method} onChange={v => setUpscaleSettings({...upscaleSettings, method: v as ResampleMethod})} options={[
                    {value: 'smooth', label: 'Smooth (Bicubic)'}, {value: 'pixelated', label: 'Pixelated (Nearest Neighbor)'}
                ]}/>
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => handlePreset(0.5)} className="text-sm bg-gray-700 hover:bg-gray-600 text-white py-1 px-3 rounded-md transition">50%</button>
                    <button onClick={() => handlePreset(1)} className="text-sm bg-gray-700 hover:bg-gray-600 text-white py-1 px-3 rounded-md transition">100%</button>
                    <button onClick={() => handlePreset(2)} className="text-sm bg-gray-700 hover:bg-gray-600 text-white py-1 px-3 rounded-md transition">200%</button>
                    <button onClick={() => handlePreset(4)} className="text-sm bg-gray-700 hover:bg-gray-600 text-white py-1 px-3 rounded-md transition">400%</button>
                </div>
            </div>
        );
        break;
      case 'background':
        controlElement = (
          <textarea value={backgroundPrompt} onChange={(e) => setBackgroundPrompt(e.target.value)} placeholder="e.g., A beautiful beach at sunset, a futuristic city skyline..." className="w-full bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition resize-none" rows={3} disabled={isLoading} />
        );
        break;
      case 'inspiration':
        controlElement = (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-300">Reference Image</label>
                {referenceImageUrl ? (
                  <div className="relative group aspect-square bg-gray-900/50 rounded-md">
                    <img src={referenceImageUrl} alt="Reference" className="w-full h-full object-contain rounded-md" />
                    <button onClick={clearReferenceImage} title="Remove reference image" className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100 hover:bg-black/80">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                ) : ( <div className="aspect-square"><ImageUpload onImageUpload={handleReferenceImageUpload} /></div> )}
              </div>
              <div className="space-y-4">
                  <textarea value={inspirationPrompt} onChange={(e) => setInspirationPrompt(e.target.value)} placeholder="e.g., Change the art style, make it winter..." className="w-full bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 h-24 resize-none" disabled={isLoading} />
                  <div>
                      <label htmlFor="inspiration-strength" className="block text-sm font-medium text-gray-300 mb-2">Strength: <span className="font-mono bg-gray-700 text-white py-1 px-2 rounded-md">{inspirationStrength}</span></label>
                      <input type="range" id="inspiration-strength" min="0" max="100" step="1" value={inspirationStrength} onChange={(e) => setInspirationStrength(Number(e.target.value))} disabled={isLoading} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
                  </div>
              </div>
          </div>
          );
        break;
      case 'expand':
        const aspectRatios = ['Original', '1:1', '4:3', '3:4', '16:9', '9:16', '21:9', '9:21'];
        controlElement = (
            <div className="space-y-4 text-gray-300">
                <div>
                     <label className="block text-sm font-medium mb-2">Prompt (Optional)</label>
                     <textarea 
                        value={prompt} 
                        onChange={(e) => setPrompt(e.target.value)} 
                        placeholder="Describe the scene to extend (e.g. 'A lush forest', 'Outer space')..." 
                        className="w-full bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition resize-none" 
                        rows={2} 
                        disabled={isLoading} 
                    />
                </div>
                <div>
                    <label className="font-medium mb-2 block">Aspect Ratio</label>
                    <div className="flex flex-wrap gap-2">
                        {aspectRatios.map(ratio => (
                            <button
                                key={ratio}
                                onClick={() => setExpandAspectRatio(ratio.toLowerCase())}
                                className={`text-sm py-1 px-3 rounded-md transition ${expandAspectRatio === ratio.toLowerCase() ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600'}`}
                            >
                                {ratio}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="space-y-3">
                    <label htmlFor="expand-scale" className="font-medium">Content Scale: <span className="font-mono bg-gray-700 text-white py-1 px-2 rounded-md">{expandScale}%</span></label>
                    <input type="range" id="expand-scale" min="10" max="100" step="1" value={expandScale} onChange={(e) => setExpandScale(Number(e.target.value))} disabled={isLoading} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
                    <p className="text-sm text-gray-400">Scales the original content within the new frame. 100% means it touches the edges.</p>
                </div>
            </div>
        );
        break;
      case 'prompt':
      default:
        controlElement = (
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g., Add a retro filter, remove the person in the background..." className="w-full bg-gray-900 border border-gray-600 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition resize-none" rows={3} disabled={isLoading} />
        );
        break;
    }

    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg">
            <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="flex-grow w-full">
                    {controlElement}
                </div>
                {showApplyInfo && <p className="text-sm text-gray-400 flex-shrink-0 w-full sm:w-auto text-center">Use the <ApplyIcon /> button above the preview pane to apply your changes.</p>}
                {showGenerateButton && (
                    <button onClick={onGenerate} disabled={isLoading} className="w-full sm:w-auto bg-indigo-600 text-white font-bold py-3 px-6 rounded-md hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center">
                        {isLoading ? <Spinner /> : 'Generate'}
                    </button>
                )}
            </div>
        </div>
    );
};

const UtilityControls: React.FC<{
    utilityState: UtilityState;
    setUtilityState: (u: UtilityState) => void;
    isLoading: boolean;
}> = ({ utilityState, setUtilityState, isLoading }) => {
    const [activeTab, setActiveTab] = useState<UtilityTab>('transform');

    const handleStateChange = <K extends keyof UtilityState>(key: K, value: UtilityState[K]) => {
        setUtilityState({ ...utilityState, [key]: value });
    };
    
    const tabs: {id: UtilityTab, label: string}[] = [
        {id: 'transform', label: 'Transform'},
        {id: 'pixelize', label: 'Pixelize'},
        {id: 'adjustments', label: 'Adjustments'},
        {id: 'compression', label: 'Compression'},
    ]

    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 shadow-lg">
            <div className="border-b border-gray-700 mb-4">
                <nav className="-mb-px flex space-x-4 overflow-x-auto" aria-label="Tabs">
                    {tabs.map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                            className={`${ activeTab === tab.id ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}
                            whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>
            </div>

            <div className="space-y-4 text-gray-300 max-h-96 overflow-y-auto pr-2">
                {activeTab === 'transform' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Width" type="number" value={utilityState.width} onChange={v => handleStateChange('width', Number(v))} min={1} />
                            <Input label="Height" type="number" value={utilityState.height} onChange={v => handleStateChange('height', Number(v))} min={1}/>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Checkbox label="Flip Horizontally" checked={utilityState.flipH} onChange={v => handleStateChange('flipH', v)} />
                            <Checkbox label="Flip Vertically" checked={utilityState.flipV} onChange={v => handleStateChange('flipV', v)} />
                        </div>
                        <Select label="Rotation" value={utilityState.rotation} onChange={v => handleStateChange('rotation', Number(v))} options={[
                            {value: 0, label: '0°'}, {value: 90, label: '90°'}, {value: 180, label: '180°'}, {value: 270, label: '270°'}
                        ]}/>
                    </div>
                )}

                {activeTab === 'pixelize' && (
                    <div className="space-y-4">
                        <Slider label="Pixel Size" value={utilityState.pixelSize} onChange={v => handleStateChange('pixelSize', v)} min={1} max={100} step={1} />
                        <Slider label="Opacity" value={utilityState.pixelOpacity} onChange={v => handleStateChange('pixelOpacity', v)} min={0} max={1} step={0.05} />
                        <Select label="Pixel Shape" value={utilityState.pixelShape} onChange={v => handleStateChange('pixelShape', v as PixelShape)} options={[
                            { value: 'square', label: 'Square' },
                            { value: 'circle', label: 'Circle' },
                            { value: 'diamond', label: 'Diamond' },
                            { value: 'heart', label: 'Heart' },
                            { value: 'scanline', label: 'Scanline' },
                        ]} />
                        <div>
                            <label className="block text-sm font-medium mb-1">Pixel Colors</label>
                            <select value={utilityState.pixelPalette} onChange={e => handleStateChange('pixelPalette', e.target.value)}
                                className="w-full bg-gray-900 border border-gray-600 rounded-md p-2 text-gray-200 focus:ring-2 focus:ring-indigo-500">
                                <option value="image">Original Colors</option>
                                <option value="inverted">Inverted</option>
                                <option value="grayscale">Grayscale</option>
                                {Object.entries(paletteGroups).map(([groupLabel, palettes]) => (
                                    <optgroup label={groupLabel} key={groupLabel}>
                                        {Object.keys(palettes).map(p => {
                                            if(p === 'image') return null;
                                            if(p === 'grayscale') return null; // Handled above
                                            return (
                                                <option key={p} value={p}>
                                                    {p.replace(/([A-Z])/g, ' $1').replace(/([0-9]+)/g, ' $1').replace(/^./, (str) => str.toUpperCase())}
                                                </option>
                                            )
                                        })}
                                    </optgroup>
                                ))}
                            </select>
                        </div>
                    </div>
                )}
                
                {activeTab === 'adjustments' && (
                    <div className="space-y-4">
                        <DoubleSlider label="Sharpness" value={utilityState.sharpness} strength={utilityState.sharpnessStrength} onValueChange={v => handleStateChange('sharpness', v)} onStrengthChange={v => handleStateChange('sharpnessStrength', v)} min={0} max={5} step={0.1} />
                        <DoubleSlider label="Contrast" value={utilityState.contrast} strength={utilityState.contrastStrength} onValueChange={v => handleStateChange('contrast', v)} onStrengthChange={v => handleStateChange('contrastStrength', v)} min={0} max={2} step={0.1} />
                        <DoubleSlider label="Saturation" value={utilityState.saturation} strength={utilityState.saturationStrength} onValueChange={v => handleStateChange('saturation', v)} onStrengthChange={v => handleStateChange('saturationStrength', v)} min={0} max={2} step={0.1} />
                        <DoubleSlider label="Brightness" value={utilityState.brightness} strength={utilityState.brightnessStrength} onValueChange={v => handleStateChange('brightness', v)} onStrengthChange={v => handleStateChange('brightnessStrength', v)} min={0} max={2} step={0.1} />
                        <DoubleSlider label="Smoothing" value={utilityState.smoothing} strength={utilityState.smoothingStrength} onValueChange={v => handleStateChange('smoothing', v)} onStrengthChange={v => handleStateChange('smoothingStrength', v)} min={0} max={10} step={0.1} />
                        <DoubleSlider label="Block Point" value={utilityState.blockPoint} strength={utilityState.blockPointStrength} onValueChange={v => handleStateChange('blockPoint', v)} onStrengthChange={v => handleStateChange('blockPointStrength', v)} min={0} max={1} step={0.05} />
                        <DoubleSlider label="Detail Amount" value={utilityState.detailAmount} strength={utilityState.detailAmountStrength} onValueChange={v => handleStateChange('detailAmount', v)} onStrengthChange={v => handleStateChange('detailAmountStrength', v)} min={0} max={1} step={0.05} />
                        <DoubleSlider label="Hue Shift" value={utilityState.hueShift} strength={utilityState.hueShiftStrength} onValueChange={v => handleStateChange('hueShift', v)} onStrengthChange={v => handleStateChange('hueShiftStrength', v)} min={0} max={360} step={1} />
                    </div>
                )}

                {activeTab === 'compression' && (
                    <div className="space-y-4">
                        <Select label="Method" value={utilityState.compressionMethod} onChange={v => handleStateChange('compressionMethod', v as CompressionMethod)} options={[
                            {value: 'jpeg', label: 'JPEG'}, {value: 'png', label: 'PNG'}, {value: 'webp', label: 'WEBP'}
                        ]} />
                         <Slider label="Strength" value={utilityState.compressionStrength} onChange={v => handleStateChange('compressionStrength', v)} min={0} max={100} step={1} disabled={utilityState.compressionMethod === 'png'}/>
                         <p className="text-xs text-gray-500 -mt-2">Higher strength = smaller size, lower quality. (Not for PNG)</p>
                         <Input label="Seed" type="number" value={utilityState.compressionSeed} onChange={v => handleStateChange('compressionSeed', Number(v))} />
                         <p className="text-xs text-gray-500 -mt-2">Non-zero seed adds subtle, deterministic noise.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

const Input: React.FC<{label: string, type: string, value: string | number, onChange: (v: string) => void, min?: number, max?: number}> = ({label, type, value, onChange, ...props}) => (
    <div>
        <label className="block text-sm font-medium mb-1">{label}</label>
        <input type={type} value={String(value)} onChange={e => onChange(e.target.value)}
            className="w-full bg-gray-900 border border-gray-600 rounded-md p-2 text-gray-200 focus:ring-2 focus:ring-indigo-500" {...props} />
    </div>
)
const Select: React.FC<{label: string, value: string | number, onChange: (v: string) => void, options: {value: string | number, label: string}[]}> = ({label, value, onChange, options}) => (
    <div>
        <label className="block text-sm font-medium mb-1">{label}</label>
        <select value={String(value)} onChange={e => onChange(e.target.value)}
            className="w-full bg-gray-900 border border-gray-600 rounded-md p-2 text-gray-200 focus:ring-2 focus:ring-indigo-500">
            {options.map(opt => ( <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option> ))}
        </select>
    </div>
)
const Checkbox: React.FC<{label: string, checked: boolean, onChange: (v: boolean) => void, disabled?: boolean}> = ({label, checked, onChange, disabled}) => (
    <label className={`flex items-center space-x-2 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} disabled={disabled}
            className="h-4 w-4 rounded bg-gray-700 border-gray-600 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50" />
        <span className="text-sm">{label}</span>
    </label>
)
const Slider: React.FC<{label: string, value: number, onChange: (v: number) => void, min: number, max: number, step: number, disabled?: boolean}> = ({label, value, onChange, ...props}) => (
    <div>
        <label className="block text-sm font-medium mb-1">{label}: <span className="font-mono bg-gray-700 text-white py-0.5 px-2 rounded-md text-xs">{value}</span></label>
        <input type="range" value={value} onChange={e => onChange(Number(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer disabled:opacity-50" {...props} />
    </div>
)
const DoubleSlider: React.FC<{label: string, value: number, strength: number, onValueChange: (v: number) => void, onStrengthChange: (v: number) => void, min: number, max: number, step: number}> = ({label, value, strength, onValueChange, onStrengthChange, ...props}) => (
     <div className="grid grid-cols-3 gap-4 items-center">
        <label className="text-sm font-medium">{label}</label>
        <div className="col-span-2 space-y-2">
            <div>
                <span className="text-xs text-gray-400">Value: {value}</span>
                <input title={`${label} Value`} type="range" value={value} onChange={e => onValueChange(Number(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" {...props} />
            </div>
             <div>
                <span className="text-xs text-gray-400">Strength: {strength.toFixed(2)}</span>
                <input title={`${label} Strength`} type="range" value={strength} onChange={e => onStrengthChange(Number(e.target.value))} className="w-full h-2 bg-indigo-900/50 rounded-lg appearance-none cursor-pointer" min={0} max={1} step={0.05} />
            </div>
        </div>
    </div>
)

// --- UTILITY/TUNING CANVAS FUNCTIONS ---
const runAllTuning = (imageData: ImageData, settings: TuningState) => {
    const data = imageData.data;
    const { vibrance, temperature, gamma } = settings;

    if (vibrance === 0 && temperature === 0 && gamma === 1) return;

    for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i+1];
        let b = data[i+2];

        // Temperature
        if (temperature !== 0) {
            r += temperature;
            b -= temperature;
        }

        // Gamma
        if (gamma !== 1) {
            r = 255 * Math.pow(r / 255, 1 / gamma);
            g = 255 * Math.pow(g / 255, 1 / gamma);
            b = 255 * Math.pow(b / 255, 1 / gamma);
        }

        // Vibrance
        if (vibrance !== 0) {
             const avg = (r + g + b) / 3;
             const max = Math.max(r, Math.max(g, b));
             const amt = ((Math.abs(max - avg) * 2) / 255) * (vibrance / 100);
             if (r !== max) r += (max - r) * amt;
             if (g !== max) g += (max - g) * amt;
             if (b !== max) b += (max - b) * amt;
        }

        data[i] = Math.max(0, Math.min(255, r));
        data[i+1] = Math.max(0, Math.min(255, g));
        data[i+2] = Math.max(0, Math.min(255, b));
    }
};

const processAdjustments = (imageData: ImageData, settings: UtilityState) => {
    const data = imageData.data;
    
    // --- Basic Adjustments (Brightness/Contrast/Saturation) ---
    if (settings.contrast !== 1 || settings.brightness !== 1 || settings.saturation !== 1) {
         for (let i = 0; i < data.length; i += 4) {
            let r = data[i], g = data[i+1], b = data[i+2];
            
            // Brightness
            r *= settings.brightness; g *= settings.brightness; b *= settings.brightness;
            
            // Contrast
            r = (r - 128) * settings.contrast + 128;
            g = (g - 128) * settings.contrast + 128;
            b = (b - 128) * settings.contrast + 128;
            
            // Saturation
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            r = lum + (r - lum) * settings.saturation;
            g = lum + (g - lum) * settings.saturation;
            b = lum + (b - lum) * settings.saturation;

            data[i] = Math.max(0, Math.min(255, r));
            data[i+1] = Math.max(0, Math.min(255, g));
            data[i+2] = Math.max(0, Math.min(255, b));
         }
    }
}

const processPixelization = (ctx: CanvasRenderingContext2D, w: number, h: number, settings: UtilityState) => {
    if (settings.pixelSize <= 1) return;

    const size = Math.floor(settings.pixelSize);
    
    // We read the source from the canvas, which currently holds the adjusted image
    const sourceData = ctx.getImageData(0, 0, w, h).data;
    
    // Prepare Palette if needed
    let palette: number[][] | null = null;
    if (settings.pixelPalette !== 'image' && settings.pixelPalette !== 'inverted' && settings.pixelPalette !== 'grayscale' && flattenedPalettes[settings.pixelPalette]) {
        palette = flattenedPalettes[settings.pixelPalette];
    }

    // Iterate blocks
    for (let y = 0; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
            // Determine block boundaries
            const blockW = Math.min(size, w - x);
            const blockH = Math.min(size, h - y);

            // Calculate average color
            let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;
            for (let py = 0; py < blockH; py++) {
                for (let px = 0; px < blockW; px++) {
                    const i = ((y + py) * w + (x + px)) * 4;
                    rAcc += sourceData[i];
                    gAcc += sourceData[i+1];
                    bAcc += sourceData[i+2];
                    aAcc += sourceData[i+3];
                }
            }

            const count = blockW * blockH;
            let rAvg = Math.round(rAcc / count);
            let gAvg = Math.round(gAcc / count);
            let bAvg = Math.round(bAcc / count);
            const aAvg = Math.round(aAcc / count); 

            // Apply Pixel Palette Logic
            if (settings.pixelPalette === 'inverted') {
                rAvg = 255 - rAvg;
                gAvg = 255 - gAvg;
                bAvg = 255 - bAvg;
            } else if (settings.pixelPalette === 'grayscale') {
                 const avg = Math.round((rAvg + gAvg + bAvg) / 3);
                 rAvg = avg; gAvg = avg; bAvg = avg;
            } else if (palette) {
                const closest = getClosestColor(rAvg, gAvg, bAvg, palette);
                rAvg = closest[0];
                gAvg = closest[1];
                bAvg = closest[2];
            }

            // To support transparency in pixelization:
            // 1. Calculate final alpha (average alpha * global opacity setting)
            // 2. Clear the block (to remove original high-res pixels)
            // 3. Draw the new pixel shape
            
            // Normalize alpha to 0-1 range for styling
            const finalAlpha = (aAvg / 255) * settings.pixelOpacity;
            
            ctx.fillStyle = `rgba(${rAvg},${gAvg},${bAvg},${finalAlpha})`; 
            
            // CRITICAL: Clear the area first to support true transparency/replacement
            // instead of drawing on top of existing pixels
            ctx.clearRect(x, y, blockW, blockH);

            if (settings.pixelShape === 'square') {
                 ctx.fillRect(x, y, blockW, blockH);
            } else {
                 const cx = x + size / 2;
                 const cy = y + size / 2;
                 const radius = (size / 2) * 0.9; // Slight gap

                 if (settings.pixelShape === 'circle') {
                     ctx.beginPath();
                     ctx.arc(cx, cy, radius, 0, Math.PI * 2);
                     ctx.fill();
                 } else if (settings.pixelShape === 'diamond') {
                     ctx.beginPath();
                     ctx.moveTo(cx, y);
                     ctx.lineTo(x + size, cy);
                     ctx.lineTo(cx, y + size);
                     ctx.lineTo(x, cy);
                     ctx.fill();
                 } else if (settings.pixelShape === 'heart') {
                     ctx.beginPath();
                     const topCurveHeight = size * 0.3;
                     ctx.moveTo(cx, cy + size * 0.2);
                     ctx.bezierCurveTo(cx, cy - size * 0.4, x, cy - topCurveHeight, x, cy);
                     ctx.bezierCurveTo(x, cy + size * 0.3, cx, y + size, cx, y + size);
                     ctx.bezierCurveTo(cx, y + size, x + size, cy + size * 0.3, x + size, cy);
                     ctx.bezierCurveTo(x + size, cy - topCurveHeight, cx, cy - size * 0.4, cx, cy + size * 0.2);
                     ctx.fill();
                 } else if (settings.pixelShape === 'scanline') {
                     ctx.fillRect(x, y, blockW, blockH * 0.7);
                 }
            }
        }
    }
}


const resizeImage = (sourceFile: File, width: number, height: number, method: ResampleMethod): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(sourceFile);
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject('Canvas context failed');
            ctx.imageSmoothingEnabled = method === 'smooth';
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(objectUrl);
            resolve(canvas.toDataURL(sourceFile.type));
        };
        img.onerror = () => { URL.revokeObjectURL(objectUrl); reject('Image load failed'); };
        img.src = objectUrl;
    });
};

const paletteGroups = {
    'Standard': {
        image: null,
        grayscale: Array.from({length: 256}, (_, i) => [i,i,i]),
        monochrome: [[0,0,0], [64,64,64], [128,128,128], [192,192,192], [255,255,255]],
    },
    'Simple & Two-Tone': {
         bw: [[0,0,0], [255,255,255]],
         redBlack: [[0,0,0], [255,0,0]],
         greenBlack: [[0,0,0], [0,255,0]],
         blueWhite: [[0,0,255], [255,255,255]],
         amberBlack: [[0,0,0], [255, 176, 0]],
         gbGreen: [[15, 56, 15], [155, 188, 15]],
         warm2: [[43, 29, 14], [255, 189, 66]],
         cool2: [[2, 12, 28], [156, 255, 243]],
    },
    'Artistic & Mood': {
        warm: [[43, 29, 14], [92, 44, 6], [166, 59, 6], [219, 112, 10], [255, 189, 66], [255, 246, 211]],
        cold: [[2, 12, 28], [15, 42, 63], [32, 88, 108], [58, 166, 166], [156, 255, 243], [255, 255, 255]],
        twilight: [[30, 10, 40], [70, 30, 80], [120, 60, 100], [180, 100, 120], [240, 180, 180]],
        forest: [[10, 30, 20], [30, 70, 40], [60, 120, 70], [140, 180, 120], [220, 240, 200]],
        sunset: [[40, 10, 30], [100, 30, 50], [180, 70, 50], [240, 140, 60], [255, 220, 120]],
        soil: [[38, 27, 18], [81, 58, 39], [122, 90, 62], [166, 128, 94], [204, 170, 136]],
    },
    'System & Retro': {
        system1: [[0,0,0], [255,255,255]],
        windows95: [[0,0,0], [0,0,128], [0,128,0], [0,128,128], [128,0,0], [128,0,128], [128,128,0], [192,192,192], [128,128,128], [0,0,255], [0,255,0], [0,255,255], [255,0,0], [255,0,255], [255,255,0], [255,255,255], [212,208,200], [236,233,216]],
        windowsXP: [[0,0,0], [0,0,128], [0,128,0], [0,128,128], [128,0,0], [128,0,128], [128,128,0], [192,192,192], [128,128,128], [0,0,255], [0,255,0], [0,255,255], [255,0,0], [255,0,255], [255,255,0], [255,255,255], [212,208,200], [236,233,216]],
        gameboy: [[155,188,15], [139,172,15], [48,98,48], [15,56,15]],
        nes: [[0,0,0], [255,255,255], [255,0,0], [0,255,0], [0,0,255], [255,255,0], [255,0,255], [0,255,255], [128,128,128]],
        snes: [[0,0,0], [255,255,255], [255,0,0], [0,255,0], [0,0,255], [255,255,0], [255,0,255], [0,255,255], [128,0,0], [0,128,0], [0,0,128]],
        genesis: [[0,0,0], [255,255,255], [255,0,0], [0,255,0], [0,0,255], [255,255,0], [255,0,255], [0,255,255], [128,128,128], [192,192,192]],
        amiga: [[0,0,0], [255,255,255], [255,0,0], [0,255,0], [0,0,255], [255,255,0], [255,0,255], [0,255,255], [128,128,128], [170,170,170]],
        ps1: [[0,0,0], [255,255,255], [128,128,128], [255,0,0], [0,255,0], [0,0,255], [255,255,0], [255,0,255], [0,255,255]],
        ps2: [[0,0,0], [255,255,255], [0,0,128], [0,128,0], [128,0,0], [128,128,128], [192,192,192], [255,0,0], [0,255,0], [0,0,255]],
        ps3: [[0,0,0], [255,255,255], [64,64,64], [128,128,128], [192,192,192], [255,0,0], [0,255,0], [0,0,255]],
        xbox: [[0,0,0], [255,255,255], [0,128,0], [0,255,0], [128,128,128], [192,192,192], [255,0,0], [0,0,255]],
        xbox360: [[0,0,0], [255,255,255], [0,128,0], [0,255,0], [128,128,128], [192,192,192], [255,0,0], [0,0,255], [0,128,128]],
        xboxOne: [[0,0,0], [255,255,255], [0,128,0], [0,255,0], [128,128,128], [192,192,192], [255,0,0], [0,0,255], [0,128,128]],
    },
    'Themed': {
        vaporwave: [[255,102,204], [102,0,204], [51,255,255], [255,153,204], [153,0,204], [255,255,255], [0,0,0]],
        cyberpunk: [[0,0,0], [255,0,255], [0,255,255], [255,255,0], [255,0,0], [0,255,0], [0,0,255], [255,255,255], [128,0,128]],
        matrix: [[0,0,0], [0,255,0], [0,128,0], [0,64,0], [0,32,0], [0,16,0], [0,8,0], [255,255,255]],
        retro80s: [[255,0,255], [0,255,255], [255,255,0], [255,0,0], [0,255,0], [0,0,255], [255,255,255], [0,0,0]],
        solarpunk: [[0,255,0], [255,255,0], [0,128,0], [255,204,0], [128,255,128], [255,255,255], [0,0,0]],
        steampunk: [[139,69,19], [205,133,63], [245,222,179], [255,215,0], [192,192,192], [0,0,0]],
        pastel: [[255,182,193], [173,216,230], [240,230,140], [221,160,221], [245,245,220], [255,255,255]],
    },
    'Halloween': {
        halloweenClassic: [[0,0,0], [255,128,0], [255,0,0], [128,0,128], [255,255,255], [128,128,128], [255,0,255]],
        autumn: [[30, 29, 29], [86, 84, 84], [156, 85, 56], [158, 157, 157]],
        badDream: [[17, 22, 27], [34, 40, 46], [61, 59, 66], [81, 91, 94], [153, 113, 121], [105, 127, 130], [149, 157, 151], [237, 238, 238]],
        bleedout: [[35, 34, 32], [130, 43, 42], [183, 102, 106], [144, 143, 141]],
        candlelit: [[19, 7, 10], [145, 89, 54], [142, 128, 88], [177, 179, 175]],
        carving: [[41, 30, 28], [57, 38, 32], [83, 50, 37], [120, 65, 52], [151, 95, 58], [168, 151, 94], [179, 179, 169], [243, 237, 233]],
        cauldron: [[37, 31, 42], [53, 27, 73], [73, 30, 107], [93, 37, 139], [102, 37, 165], [119, 36, 165], [151, 73, 166], [183, 170, 194]],
        costume: [[26, 23, 17], [67, 70, 38], [172, 73, 46], [183, 159, 76]],
        creature: [[17, 20, 14], [28, 35, 20], [40, 55, 29], [84, 44, 33], [55, 74, 42], [70, 96, 49], [147, 82, 58], [75, 105, 72], [96, 118, 61], [109, 139, 55], [115, 137, 89], [117, 148, 65], [160, 155, 66], [136, 160, 136], [217, 220, 214], [250, 250, 249]],
        eclipse: [[32, 30, 29], [64, 49, 46], [100, 82, 46], [149, 70, 47], [114, 103, 90], [167, 147, 121], [170, 158, 69], [229, 227, 225]],
        evening: [[37, 20, 16], [73, 65, 75], [64, 75, 142], [111, 68, 112], [155, 63, 104], [55, 103, 39], [75, 112, 130], [228, 224, 226]],
        fester: [[48, 59, 49], [100, 112, 77], [146, 156, 95], [166, 168, 163]],
        fright: [[42, 38, 34], [83, 50, 67], [146, 57, 86], [78, 86, 76], [123, 117, 83], [168, 160, 156], [173, 170, 82], [220, 217, 214]],
        ghost: [[27, 26, 30], [58, 42, 62], [47, 55, 85], [89, 67, 71], [85, 94, 127], [113, 116, 140], [164, 165, 174], [239, 240, 241]],
        ghouls: [[29, 30, 19], [81, 45, 32], [67, 70, 51], [160, 71, 54], [70, 110, 63], [142, 120, 97], [175, 157, 87], [218, 217, 213]],
        glowstick: [[18, 27, 28], [27, 48, 50], [41, 73, 74], [67, 110, 97], [103, 136, 135], [118, 170, 78], [155, 174, 151], [246, 247, 248]],
        gore: [[38, 34, 30], [51, 58, 68], [99, 49, 42], [78, 84, 96], [142, 73, 58], [124, 121, 122], [166, 133, 98], [177, 171, 164]],
        goth2: [[32, 32, 32], [51, 51, 51], [69, 69, 69], [94, 94, 94], [117, 117, 117], [141, 141, 141], [182, 182, 182], [254, 254, 254]],
        goth3: [[14, 14, 13], [37, 36, 29], [63, 62, 47], [87, 85, 66], [110, 108, 87], [126, 125, 106], [169, 169, 165], [237, 237, 237]],
        goth: [[34, 34, 35], [46, 46, 48], [70, 68, 83], [104, 94, 93], [109, 104, 137], [165, 152, 142], [180, 179, 175], [250, 250, 250]],
        haunted: [[13, 12, 13], [31, 26, 34], [53, 29, 81], [69, 36, 108], [53, 47, 50], [76, 68, 70], [93, 80, 99], [111, 104, 82], [116, 103, 118], [135, 116, 148], [142, 135, 109], [153, 143, 161], [163, 155, 137], [174, 168, 120], [214, 210, 190], [230, 231, 235]],
        hocus: [[50, 34, 52], [98, 58, 76], [152, 140, 141], [225, 219, 221]],
        hollow: [[24, 22, 22], [26, 41, 81], [88, 68, 51], [146, 135, 104]],
        horrorshow: [[27, 23, 26], [131, 43, 41], [83, 84, 89], [157, 156, 152]],
        insects: [[25, 29, 32], [73, 90, 88], [122, 104, 115], [199, 196, 199]],
        jumpscare: [[25, 23, 23], [136, 66, 47], [75, 90, 78], [137, 144, 117]],
        lantern: [[36, 40, 49], [55, 63, 85], [135, 47, 35], [40, 69, 119], [76, 100, 127], [155, 87, 41], [103, 121, 142], [216, 189, 172]],
        monster: [[40, 35, 33], [68, 46, 45], [112, 47, 60], [153, 55, 73], [92, 101, 55], [131, 149, 67], [158, 172, 109], [240, 241, 232]],
        night: [[20, 23, 32], [27, 33, 56], [35, 52, 84], [50, 80, 113], [67, 119, 144], [101, 164, 165], [141, 175, 175], [254, 254, 254]],
        ogre: [[32, 29, 19], [61, 67, 35], [139, 66, 64], [84, 99, 110], [90, 105, 52], [123, 134, 73], [163, 168, 152], [235, 237, 237]],
        popcorn: [[30, 24, 19], [49, 31, 21], [69, 38, 23], [89, 46, 27], [111, 53, 30], [133, 68, 36], [106, 77, 45], [147, 90, 44], [136, 113, 77], [161, 115, 50], [172, 138, 56], [175, 154, 60], [171, 157, 110], [178, 169, 64], [177, 171, 150], [223, 214, 175]],
        pumpkin3: [[29, 22, 18], [61, 40, 31], [110, 54, 34], [145, 81, 46], [163, 127, 74], [179, 164, 113], [187, 183, 164], [250, 250, 248]],
        pumpkins2: [[29, 23, 21], [52, 38, 30], [114, 55, 45], [93, 71, 56], [135, 89, 56], [142, 122, 98], [180, 170, 161], [233, 230, 227]],
        pumpkins: [[17, 14, 14], [46, 28, 23], [76, 38, 27], [61, 54, 52], [104, 54, 38], [91, 76, 69], [131, 71, 50], [163, 80, 47], [107, 99, 93], [151, 97, 75], [134, 123, 115], [162, 120, 99], [160, 146, 134], [172, 165, 152], [180, 180, 177], [222, 220, 217]],
        reanimated: [[12, 12, 12], [39, 16, 22], [76, 26, 49], [73, 53, 55], [58, 64, 48], [149, 66, 110], [83, 99, 57], [137, 86, 100], [112, 110, 106], [106, 130, 59], [146, 137, 116], [146, 162, 107], [156, 164, 131], [169, 165, 165], [176, 177, 104], [245, 245, 245]],
        rot: [[40, 55, 57], [121, 54, 45], [75, 107, 109], [181, 193, 194]],
        scaredyCat: [[26, 27, 20], [59, 63, 39], [150, 68, 40], [91, 99, 65], [134, 137, 109], [129, 159, 58], [187, 196, 157], [237, 241, 228]],
        slime: [[29, 24, 22], [56, 52, 47], [63, 53, 89], [124, 59, 115], [92, 92, 64], [132, 124, 108], [168, 163, 166], [251, 251, 251]],
        spirits: [[36, 21, 20], [62, 58, 72], [64, 84, 135], [164, 150, 152]],
        swamp: [[22, 23, 24], [90, 119, 134], [169, 162, 76], [193, 203, 207]],
        treat: [[37, 17, 28], [87, 30, 59], [140, 50, 101], [246, 244, 245]],
        trick: [[40, 27, 20], [89, 44, 27], [143, 53, 38], [222, 199, 195]],
        venom: [[33, 31, 29], [57, 56, 49], [128, 59, 48], [92, 86, 73], [127, 120, 100], [159, 154, 102], [160, 158, 144], [224, 224, 222]],
        witchHut: [[17, 17, 17], [34, 25, 21], [92, 50, 35], [48, 85, 40], [153, 62, 40], [163, 106, 51], [145, 145, 141], [248, 248, 248]],
        witching: [[44, 46, 46], [89, 79, 87], [139, 109, 130], [183, 182, 171]],
        wolfman: [[25, 18, 16], [93, 59, 32], [151, 104, 65], [178, 171, 128]],
        zombie: [[16, 14, 20], [146, 42, 173], [144, 177, 70], [227, 217, 231]],
    }
};

const flattenedPalettes = Object.values(paletteGroups).reduce((acc, group) => ({ ...acc, ...group }), {}) as Record<string, number[][] | null>;

export default ImageEditor;
