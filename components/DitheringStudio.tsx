
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PhotoIcon } from './icons/PhotoIcon';
import { MagicIcon } from './icons/MagicIcon';
import { GlyphIcon } from './icons/GlyphIcon';

// --- ENGINE LOGIC ADAPTED FROM DitheringStudio V7 ---

type EngineOptions = {
    brightness: number;
    contrast: number;
    saturation: number;
    grayscale: boolean;
    algo: string;
    strength: number;
    threshold: number;
    noise: number;
    serpentine: boolean;
};

const Engine = {
    kernels: {
        'floyd': [[1,0,7/16],[-1,1,3/16],[0,1,5/16],[1,1,1/16]],
        'false-floyd': [[1,0,3/8],[0,1,3/8],[1,1,2/8]],
        'stucki': [[1,0,8/42],[2,0,4/42],[-2,1,2/42],[-1,1,4/42],[0,1,8/42],[1,1,4/42],[2,1,2/42],[-2,2,1/42],[-1,2,2/42],[0,2,4/42],[1,2,2/42],[2,2,1/42]],
        'atkinson': [[1,0,1/8],[2,0,1/8],[-1,1,1/8],[0,1,1/8],[1,1,1/8],[0,2,1/8]],
        'burkes': [[1,0,8/32],[2,0,4/32],[-2,1,2/32],[-1,1,4/32],[0,1,8/32],[1,1,4/32],[2,1,2/32]],
        'sierra': [[1,0,5/32],[2,0,3/32],[-2,1,2/32],[-1,1,4/32],[0,1,5/32],[1,1,4/32],[2,1,2/32],[-1,2,2/32],[0,2,3/32],[1,2,2/32]],
        'lite': [[1,0,2/4],[-1,1,1/4],[0,1,1/4]]
    } as Record<string, number[][]>,

    bayer4: [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5]
    ],
    bayer8: [
        [0, 32, 8, 40, 2, 34, 10, 42],
        [48, 16, 56, 24, 50, 18, 58, 26],
        [12, 44, 4, 36, 14, 46, 6, 38],
        [60, 28, 52, 20, 62, 30, 54, 22],
        [3, 35, 11, 43, 1, 33, 9, 41],
        [51, 19, 59, 27, 49, 17, 57, 25],
        [15, 47, 7, 39, 13, 45, 5, 37],
        [63, 31, 55, 23, 61, 29, 53, 21]
    ],

    process(data32: Uint32Array, w: number, h: number, opts: EngineOptions, paletteColors: number[]) {
        const len = w * h;
        const fBuffer = new Float32Array(len * 3);
        const factor = (259 * (opts.contrast + 255)) / (255 * (259 - opts.contrast));

        // 1. FILL BUFFER
        for(let i=0; i<len; i++) {
            let c = data32[i];
            let r = c & 0xFF;
            let g = (c >> 8) & 0xFF;
            let b = (c >> 16) & 0xFF;

            r += opts.brightness; g += opts.brightness; b += opts.brightness;
            r = factor * (r - 128) + 128;
            g = factor * (g - 128) + 128;
            b = factor * (b - 128) + 128;

            const luma = 0.299*r + 0.587*g + 0.114*b;
            if (opts.grayscale) { r=g=b=luma; }
            else if (opts.saturation !== 0) {
                r = luma + (r - luma) * (1 + opts.saturation/100);
                g = luma + (g - luma) * (1 + opts.saturation/100);
                b = luma + (b - luma) * (1 + opts.saturation/100);
            }

            // Apply Noise
            if (opts.noise > 0) {
                const n = opts.noise;
                r += (Math.random() - 0.5) * n;
                g += (Math.random() - 0.5) * n;
                b += (Math.random() - 0.5) * n;
            }

            fBuffer[i*3] = r; fBuffer[i*3+1] = g; fBuffer[i*3+2] = b;
        }

        // Palette Helper
        const getNearest = (r: number, g: number, b: number) => {
             if(paletteColors.length === 0) return (255<<24)|(b<<16)|(g<<8)|r;
             let min = Infinity;
             let best = paletteColors[0];
             for(let i=0; i<paletteColors.length; i++) {
                 const c = paletteColors[i];
                 const cr = c & 0xFF;
                 const cg = (c >> 8) & 0xFF;
                 const cb = (c >> 16) & 0xFF;
                 const dist = (r-cr)*(r-cr) + (g-cg)*(g-cg) + (b-cb)*(b-cb);
                 if(dist < min) { min = dist; best = c; }
             }
             return best;
        };

        // 2. DITHER
        if(opts.algo === 'none') {
            for(let i=0; i<len; i++) {
                const r = Math.min(255, Math.max(0, fBuffer[i*3]));
                const g = Math.min(255, Math.max(0, fBuffer[i*3+1]));
                const b = Math.min(255, Math.max(0, fBuffer[i*3+2]));
                data32[i] = getNearest(r,g,b);
            }
            return;
        }

        // Bayer Ordered Dithering
        if(opts.algo.startsWith('bayer')) {
            const size = opts.algo === 'bayer8' ? 8 : 4;
            const mat = opts.algo === 'bayer8' ? this.bayer8 : this.bayer4;
            const s = opts.strength / 100;
            const bleed = opts.threshold;

            for(let y=0; y<h; y++) {
                for(let x=0; x<w; x++) {
                    const idx = (y * w + x) * 3;
                    let r = fBuffer[idx];
                    let g = fBuffer[idx+1];
                    let b = fBuffer[idx+2];
                    
                    // Bleed
                    r += bleed; g += bleed; b += bleed;

                    const threshold = mat[y % size][x % size] / (size * size);
                    // Standard ordered dithering logic: offset color value based on threshold
                    const offset = (threshold - 0.5) * (255 * s); 

                    const cR = Math.min(255, Math.max(0, r + offset));
                    const cG = Math.min(255, Math.max(0, g + offset));
                    const cB = Math.min(255, Math.max(0, b + offset));

                    data32[y*w+x] = getNearest(cR, cG, cB);
                }
            }
            return;
        }

        // Error Diffusion
        const kernel = this.kernels[opts.algo] || this.kernels.floyd;
        const s = opts.strength / 100;
        const bleed = opts.threshold; 

        for(let y=0; y<h; y++) {
            const rev = opts.serpentine && (y % 2 === 1);
            const start = rev ? w - 1 : 0;
            const end = rev ? -1 : w;
            const step = rev ? -1 : 1;

            for(let x=start; x !== end; x += step) {
                const idx = (y * w + x) * 3;
                let oldR = fBuffer[idx];
                let oldG = fBuffer[idx+1];
                let oldB = fBuffer[idx+2];

                oldR += bleed; oldG += bleed; oldB += bleed;

                const cR = Math.min(255, Math.max(0, oldR));
                const cG = Math.min(255, Math.max(0, oldG));
                const cB = Math.min(255, Math.max(0, oldB));
                
                const nearest = getNearest(cR, cG, cB);
                data32[y*w+x] = nearest;

                const nR = nearest & 0xFF;
                const nG = (nearest >> 8) & 0xFF;
                const nB = (nearest >> 16) & 0xFF;

                const eR = (oldR - nR) * s;
                const eG = (oldG - nG) * s;
                const eB = (oldB - nB) * s;

                for(let k=0; k<kernel.length; k++) {
                    const kx = kernel[k][0] * (rev ? -1 : 1);
                    const ky = kernel[k][1];
                    const kf = kernel[k][2];
                    const nx = x + kx;
                    const ny = y + ky;

                    if(nx >= 0 && nx < w && ny >= 0 && ny < h) {
                        const nIdx = (ny * w + nx) * 3;
                        fBuffer[nIdx] += eR * kf;
                        fBuffer[nIdx+1] += eG * kf;
                        fBuffer[nIdx+2] += eB * kf;
                    }
                }
            }
        }
    }
};

const PALETTE_PRESETS: Record<string, number[]> = {
    'bw': [0xFF000000, 0xFFFFFFFF],
    'gameboy': [0xFF0f380f, 0xFF306230, 0xFF8bae0b, 0xFFc7e494],
    'cga': [0xFF000000, 0xFF555555, 0xFFFFFFFF, 0xFF0000aa, 0xFF5555ff, 0xFF00aa00, 0xFF55ff55, 0xFF00aaaa, 0xFF55ffff, 0xFFaa0000, 0xFFff5555, 0xFFaa00aa, 0xFFff55ff, 0xFFaa5500, 0xFFffff55],
    'vga': [0xFF000000, 0xFF0000AA, 0xFF00AA00, 0xFF00AAAA, 0xFFAA0000, 0xFFAA00AA, 0xFFAA5500, 0xFFAAAAAA, 0xFF555555, 0xFF5555FF, 0xFF55FF55, 0xFF55FFFF, 0xFFFF5555, 0xFFFF55FF, 0xFFFFFF55, 0xFFFFFFFF],
    'vapor': [0xFFff71ce, 0xFF01cdfe, 0xFF05ffa1, 0xFFb967ff, 0xFFfffb96],
    'sepia': [0xFF2e1b0e, 0xFF4d3319, 0xFF694827, 0xFF876034, 0xFFa67c45, 0xFFc49b56, 0xFFe3bc6b, 0xFFffde82]
};

const hexToInt = (hex: string) => {
    const r = parseInt(hex.slice(1,3), 16);
    const g = parseInt(hex.slice(3,5), 16);
    const b = parseInt(hex.slice(5,7), 16);
    return (255 << 24) | (b << 16) | (g << 8) | r;
};

const intToHex = (int: number) => {
    const r = int & 0xFF;
    const g = (int >> 8) & 0xFF;
    const b = (int >> 16) & 0xFF;
    return `rgb(${r},${g},${b})`;
};

// Helper Component for Editable Values
const ValueBadge: React.FC<{
    value: number | string;
    onCommit: (val: number) => void;
    min: number;
    max: number;
}> = ({ value, onCommit, min, max }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editVal, setEditVal] = useState(String(value));

    useEffect(() => setEditVal(String(value)), [value]);

    const handleCommit = () => {
        let val = parseInt(editVal);
        if(isNaN(val)) val = typeof value === 'number' ? value : parseInt(value as string);
        val = Math.max(min, Math.min(max, val));
        onCommit(val);
        setIsEditing(false);
    };

    if (isEditing) {
        return (
            <input 
                type="number" 
                value={editVal}
                onChange={e => setEditVal(e.target.value)}
                onBlur={handleCommit}
                onKeyDown={e => {
                    if (e.key === 'Enter') handleCommit();
                    if (e.key === 'Escape') setIsEditing(false);
                }}
                className="w-16 bg-black border border-indigo-500 text-white px-1 py-0.5 rounded text-xs font-mono outline-none"
                autoFocus
            />
        );
    }

    return (
        <span 
            className="bg-gray-700 px-2 py-0.5 rounded text-xs font-mono text-indigo-400 border border-gray-600 cursor-text hover:bg-gray-600 hover:text-white hover:border-indigo-500 transition-colors min-w-[40px] text-center inline-block"
            onDoubleClick={() => setIsEditing(true)}
            title="Double-click to edit"
        >
            {value}
        </span>
    );
};

interface DitheringStudioProps {
    onEditImage?: (file: File) => void;
    onGlyphify?: (file: File) => void;
}

const DitheringStudio: React.FC<DitheringStudioProps> = ({ onEditImage, onGlyphify }) => {
    // --- State ---
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [fileName, setFileName] = useState("Click to Upload Image");
    
    // Core Params - Dual Resolution
    const [ditherResolution, setDitherResolution] = useState(128);
    const [pixelResolution, setPixelResolution] = useState(128);
    
    const [ditherActualRes, setDitherActualRes] = useState("0x0");
    const [pixelActualRes, setPixelActualRes] = useState("0x0");
    
    const [maxRes, setMaxRes] = useState(2000);
    
    // Engine Params
    const [algo, setAlgo] = useState('floyd');
    const [chaosMode, setChaosMode] = useState(false);
    const [strength, setStrength] = useState(100);
    const [threshold, setThreshold] = useState(0);
    const [noise, setNoise] = useState(0);
    const [serpentine, setSerpentine] = useState(true);

    // Pre-Processing
    const [brightness, setBrightness] = useState(0);
    const [contrast, setContrast] = useState(0);
    const [saturation, setSaturation] = useState(0);
    const [grayscale, setGrayscale] = useState(false);

    // Palette
    const [paletteMode, setPaletteMode] = useState('bw');
    const [activeColors, setActiveColors] = useState<number[]>(PALETTE_PRESETS['bw']);
    const [pickerColor, setPickerColor] = useState('#ff0000');

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const bufferRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
    const requestRef = useRef<number>(0);

    // --- Actions ---

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setFileName(file.name);
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                setImage(img);
                setMaxRes(img.width);
                // V7 Defaults: Dither at max 256, Output Pixel at max 128
                setDitherResolution(Math.min(256, img.width));
                setPixelResolution(Math.min(128, img.width));
            };
            img.src = url;
        }
    };

    const handlePaletteChange = (mode: string) => {
        setPaletteMode(mode);
        if (mode !== 'custom') {
            setActiveColors([...PALETTE_PRESETS[mode]]);
        }
    };

    const addColor = () => {
        setPaletteMode('custom');
        const int = hexToInt(pickerColor);
        if (!activeColors.includes(int)) {
            setActiveColors([...activeColors, int]);
        }
    };

    const removeColor = (idx: number) => {
        setPaletteMode('custom');
        setActiveColors(activeColors.filter((_, i) => i !== idx));
    };

    const clearPalette = () => {
        setPaletteMode('custom');
        setActiveColors([]);
    };

    // --- Render Loop ---

    const processFrame = useCallback(() => {
        if (!image || !canvasRef.current) return;

        // 1. Dithering Resolution (Processing Size)
        let ditherW = ditherResolution;
        if (ditherW < 1) ditherW = 1;
        const aspect = image.height / image.width;
        const ditherH = Math.max(1, Math.round(ditherW * aspect));

        setDitherActualRes(`${ditherW}x${ditherH}`);

        // 2. Set up Dithering Buffer
        const buffer = bufferRef.current;
        if (buffer.width !== ditherW || buffer.height !== ditherH) {
            buffer.width = ditherW;
            buffer.height = ditherH;
        }

        const bCtx = buffer.getContext('2d');
        if (!bCtx) return;
        
        bCtx.clearRect(0, 0, ditherW, ditherH);
        bCtx.drawImage(image, 0, 0, ditherW, ditherH); // Scale original image down/up to dither resolution

        // 3. Run Dithering Engine
        try {
            const idata = bCtx.getImageData(0, 0, ditherW, ditherH);
            const data32 = new Uint32Array(idata.data.buffer);

            Engine.process(data32, ditherW, ditherH, {
                brightness, contrast, saturation, grayscale,
                algo, strength, threshold, noise, serpentine
            }, activeColors);

            bCtx.putImageData(idata, 0, 0);

            // 4. Pixelization Resolution (Output Size)
            let pixW = pixelResolution;
            if (pixW < 1) pixW = 1;
            const pixH = Math.max(1, Math.round(pixW * aspect));

            setPixelActualRes(`${pixW}x${pixH}`);

            // 5. Update Display Canvas
            const canvas = canvasRef.current;
            if (canvas.width !== pixW || canvas.height !== pixH) {
                canvas.width = pixW;
                canvas.height = pixH;
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.imageSmoothingEnabled = false;
                // Draw the Dither Buffer (ditherW) onto the Display Canvas (pixW)
                ctx.drawImage(buffer, 0, 0, pixW, pixH);
            }

        } catch (e) {
            console.error(e);
        }

    }, [image, ditherResolution, pixelResolution, algo, strength, threshold, noise, serpentine, brightness, contrast, saturation, grayscale, activeColors]);

    useEffect(() => {
        requestRef.current = requestAnimationFrame(processFrame);
        return () => {
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
        };
    }, [processFrame]);

    const download = (fmt: 'png' | 'jpg') => {
        if (!canvasRef.current) return;
        const a = document.createElement('a');
        a.download = `dither_v7_${Date.now()}.${fmt}`;
        a.href = canvasRef.current.toDataURL(`image/${fmt}`, 0.9);
        a.click();
    };

    const handleAction = (action: 'edit' | 'glyph') => {
        if (!canvasRef.current) return;
        canvasRef.current.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `dither_export_${Date.now()}.png`, { type: 'image/png' });
                if (action === 'edit' && onEditImage) onEditImage(file);
                if (action === 'glyph' && onGlyphify) onGlyphify(file);
            }
        }, 'image/png');
    };

    return (
        <div className="flex flex-col lg:flex-row h-[calc(100vh-80px)] overflow-hidden bg-[#09090b] text-[#f4f4f5] font-sans">
             <style>{`
                input[type="range"] { -webkit-appearance: none; background: transparent; cursor: pointer; }
                input[type="range"]::-webkit-slider-thumb {
                    -webkit-appearance: none; height: 18px; width: 18px; border-radius: 50%;
                    background: #f4f4f5; margin-top: -6px; border: 2px solid #8b5cf6;
                    box-shadow: 0 0 10px rgba(139, 92, 246, 0.3);
                }
                .chaos-thumb input[type="range"]::-webkit-slider-thumb {
                    background: #ef4444; border-color: white; box-shadow: 0 0 15px rgba(239, 68, 68, 0.6);
                }
                input[type="range"]::-webkit-slider-runnable-track {
                    width: 100%; height: 6px; background: #333; border-radius: 3px;
                }
                .checkerboard {
                     background-image: 
                        linear-gradient(45deg, #111 25%, transparent 25%), 
                        linear-gradient(-45deg, #111 25%, transparent 25%), 
                        linear-gradient(45deg, transparent 75%, #111 75%), 
                        linear-gradient(-45deg, transparent 75%, #111 75%);
                    background-size: 24px 24px;
                    background-position: 0 0, 0 12px, 12px -12px, -12px 0px;
                }
            `}</style>

            {/* --- LEFT PANEL --- */}
            <div className="w-full lg:w-[340px] bg-[#18181b] border-r border-[#3f3f46] flex flex-col overflow-y-auto shrink-0 z-10">
                <div className="p-5 border-b border-[#3f3f46]">
                    <h1 className="text-lg text-white flex items-center gap-2 font-bold">
                        <span className="text-[#8b5cf6]">///</span> DitherStudio
                        <span className="text-[10px] bg-[#8b5cf6] text-white px-1.5 py-0.5 rounded">V7</span>
                    </h1>
                </div>

                <div className="p-5 border-b border-[#3f3f46]">
                    <h2 className="text-[11px] uppercase tracking-widest text-[#a1a1aa] font-bold mb-4">Source Image</h2>
                    <label className="block w-full border-2 border-dashed border-[#3f3f46] hover:border-[#8b5cf6] hover:bg-[#8b5cf6]/5 rounded-lg p-5 text-center cursor-pointer transition-colors relative mb-5 group">
                        <span className="text-[#a1a1aa] text-sm group-hover:text-white transition-colors">{fileName}</span>
                        <input type="file" accept="image/*" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </label>

                    <div className="mb-4">
                        <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                            <span>Dithering Resolution</span>
                            <ValueBadge value={`${ditherResolution}px`} onCommit={setDitherResolution} min={8} max={maxRes} />
                        </div>
                        <input 
                            type="range" 
                            min="8" 
                            max={maxRes} 
                            value={ditherResolution} 
                            onChange={(e) => setDitherResolution(parseInt(e.target.value))} 
                            disabled={!image}
                            className="w-full"
                        />
                        <div className="text-[10px] text-[#666] mt-1 text-right">Processing Size: {ditherActualRes}</div>
                    </div>

                    <div className="mb-4">
                        <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                            <span>Pixelization Resolution</span>
                            <ValueBadge value={`${pixelResolution}px`} onCommit={setPixelResolution} min={8} max={maxRes} />
                        </div>
                        <input 
                            type="range" 
                            min="8" 
                            max={maxRes} 
                            value={pixelResolution} 
                            onChange={(e) => setPixelResolution(parseInt(e.target.value))} 
                            disabled={!image}
                            className="w-full"
                        />
                        <div className="text-[10px] text-[#666] mt-1 text-right">Output Size: {pixelActualRes}</div>
                    </div>
                </div>

                <div className="p-5 border-b border-[#3f3f46]">
                    <h2 className="text-[11px] uppercase tracking-widest text-[#a1a1aa] font-bold mb-4">Dithering Engine</h2>
                    
                    <div className="mb-5">
                        <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium"><span>Algorithm</span></div>
                        <select 
                            value={algo} 
                            onChange={(e) => setAlgo(e.target.value)}
                            className="w-full p-2.5 bg-[#27272a] border border-[#3f3f46] text-white rounded-md text-xs focus:outline-none focus:border-[#8b5cf6]"
                        >
                            <optgroup label="Error Diffusion">
                                <option value="floyd">Floyd-Steinberg (Smooth)</option>
                                <option value="false-floyd">False Floyd (Grainy)</option>
                                <option value="stucki">Stucki (Sharp)</option>
                                <option value="atkinson">Atkinson (High Contrast)</option>
                                <option value="burkes">Burkes (Rich)</option>
                                <option value="sierra">Sierra 3 (Complex)</option>
                                <option value="lite">Sierra Lite (Fast)</option>
                            </optgroup>
                            <optgroup label="Ordered (Bayer)">
                                <option value="bayer4">Bayer 4x4 (Classic)</option>
                                <option value="bayer8">Bayer 8x8 (Detailed)</option>
                            </optgroup>
                            <optgroup label="Other">
                                <option value="none">None (Nearest Neighbor)</option>
                            </optgroup>
                        </select>
                    </div>

                    <label className="flex items-center justify-between mb-2 p-2 bg-[#27272a] rounded-md cursor-pointer hover:bg-[#333] transition-colors" title="Unlocks error limit">
                        <span className="text-sm font-medium">Unlock Chaos Mode</span>
                        <div className="relative">
                            <input type="checkbox" checked={chaosMode} onChange={(e) => setChaosMode(e.target.checked)} className="sr-only peer" />
                            <div className="w-9 h-5 bg-[#444] rounded-full peer-checked:bg-[#8b5cf6] transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
                        </div>
                    </label>

                    <div className={`mb-5 ${chaosMode ? 'chaos-thumb' : ''}`}>
                         <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                            <span>Error Intensity</span>
                            <ValueBadge value={`${strength}%`} onCommit={setStrength} min={0} max={chaosMode ? 5000 : 150} />
                        </div>
                        <input 
                            type="range" 
                            min="0" 
                            max={chaosMode ? 5000 : 150} 
                            value={strength} 
                            onChange={(e) => setStrength(parseInt(e.target.value))} 
                            className="w-full"
                        />
                    </div>
                    
                     <div className="mb-5">
                         <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                            <span>Random Noise</span>
                            <ValueBadge value={noise} onCommit={setNoise} min={0} max={255} />
                        </div>
                        <input 
                            type="range" 
                            min="0" 
                            max="255" 
                            value={noise} 
                            onChange={(e) => setNoise(parseInt(e.target.value))} 
                            className="w-full"
                        />
                    </div>

                    <div className="mb-5">
                         <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                            <span>Bleed / Glitch</span>
                            <ValueBadge value={threshold} onCommit={setThreshold} min={-128} max={128} />
                        </div>
                        <input 
                            type="range" 
                            min="-128" 
                            max="128" 
                            value={threshold} 
                            onChange={(e) => setThreshold(parseInt(e.target.value))} 
                            className="w-full"
                        />
                    </div>

                    <label className="flex items-center justify-between p-2 bg-[#27272a] rounded-md cursor-pointer hover:bg-[#333] transition-colors">
                        <span className="text-sm font-medium">Serpentine Scan</span>
                        <div className="relative">
                            <input type="checkbox" checked={serpentine} onChange={(e) => setSerpentine(e.target.checked)} className="sr-only peer" />
                            <div className="w-9 h-5 bg-[#444] rounded-full peer-checked:bg-[#8b5cf6] transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
                        </div>
                    </label>
                </div>
            </div>

            {/* --- VIEWPORT --- */}
            <div className="flex-1 bg-black relative flex items-center justify-center overflow-hidden checkerboard">
                <canvas 
                    ref={canvasRef} 
                    className="max-w-full max-h-full object-contain shadow-[0_0_50px_rgba(0,0,0,0.5)] rendering-pixelated"
                />
            </div>

            {/* --- RIGHT PANEL --- */}
            <div className="w-full lg:w-[340px] bg-[#18181b] border-l border-[#3f3f46] flex flex-col overflow-y-auto shrink-0 z-10">
                 <div className="p-5 border-b border-[#3f3f46]">
                    <h2 className="text-[11px] uppercase tracking-widest text-[#a1a1aa] font-bold mb-4">Color Palette</h2>
                    
                    <div className="mb-4">
                        <select 
                            value={paletteMode} 
                            onChange={(e) => handlePaletteChange(e.target.value)}
                            className="w-full p-2.5 bg-[#27272a] border border-[#3f3f46] text-white rounded-md text-xs focus:outline-none focus:border-[#8b5cf6]"
                        >
                            <option value="bw">1-Bit (Black & White)</option>
                            <option value="gameboy">Gameboy (4 Colors)</option>
                            <option value="cga">CGA (16 Colors)</option>
                            <option value="vga">VGA (256 Colors)</option>
                            <option value="vapor">Vaporwave</option>
                            <option value="sepia">Vintage Sepia</option>
                            <option value="custom">Custom...</option>
                        </select>
                    </div>

                    <div className="flex gap-1.5 mb-2.5">
                        <input 
                            type="color" 
                            value={pickerColor}
                            onChange={(e) => setPickerColor(e.target.value)}
                            className="flex-1 h-8 border-none p-0 cursor-pointer bg-transparent"
                        />
                        <button onClick={addColor} className="flex-1 bg-[#8b5cf6] hover:brightness-110 text-white font-bold text-xs rounded uppercase">
                            + Add
                        </button>
                        <button onClick={clearPalette} className="flex-1 bg-[#27272a] border border-[#3f3f46] text-[#ccc] hover:text-white hover:border-[#666] font-bold text-xs rounded uppercase">
                            Clear
                        </button>
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fill,minmax(24px,1fr))] gap-1.5 mt-2.5">
                        {activeColors.map((c, i) => (
                             <div 
                                key={i}
                                className="aspect-square rounded cursor-pointer border border-white/10 hover:scale-110 hover:border-white hover:shadow-lg hover:z-10 transition-transform"
                                style={{ backgroundColor: intToHex(c) }}
                                onClick={() => removeColor(i)}
                                title="Click to remove"
                            />
                        ))}
                    </div>
                 </div>

                 <div className="p-5 border-b border-[#3f3f46]">
                    <h2 className="text-[11px] uppercase tracking-widest text-[#a1a1aa] font-bold mb-4">Pre-Processing</h2>

                    {[
                        { label: 'Brightness', val: brightness, set: setBrightness, min: -100, max: 100 },
                        { label: 'Contrast', val: contrast, set: setContrast, min: -100, max: 100 },
                        { label: 'Saturation', val: saturation, set: setSaturation, min: -100, max: 100 },
                    ].map(ctrl => (
                        <div key={ctrl.label} className="mb-4">
                            <div className="flex justify-between items-center mb-2 text-[#d4d4d8] text-sm font-medium">
                                <span>{ctrl.label}</span>
                                <ValueBadge value={ctrl.val} onCommit={ctrl.set} min={ctrl.min} max={ctrl.max} />
                            </div>
                            <input 
                                type="range" 
                                min={ctrl.min} 
                                max={ctrl.max} 
                                value={ctrl.val} 
                                onChange={(e) => ctrl.set(parseInt(e.target.value))} 
                                className="w-full"
                            />
                        </div>
                    ))}

                    <label className="flex items-center justify-between p-2 bg-[#27272a] rounded-md cursor-pointer hover:bg-[#333] transition-colors mt-2">
                        <span className="text-sm font-medium">Force Grayscale</span>
                        <div className="relative">
                            <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} className="sr-only peer" />
                            <div className="w-9 h-5 bg-[#444] rounded-full peer-checked:bg-[#8b5cf6] transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
                        </div>
                    </label>
                 </div>

                 <div className="p-5">
                    <h2 className="text-[11px] uppercase tracking-widest text-[#a1a1aa] font-bold mb-4">Export</h2>
                    <div className="grid gap-2.5">
                        <button onClick={() => download('png')} className="w-full py-3 bg-[#8b5cf6] text-white font-bold text-xs rounded uppercase hover:brightness-110 transition-all">
                            Save PNG
                        </button>
                        <button onClick={() => download('jpg')} className="w-full py-3 bg-[#27272a] border border-[#3f3f46] text-[#ccc] font-bold text-xs rounded uppercase hover:text-white hover:border-[#666] transition-all">
                            Save JPG
                        </button>

                         <div className="grid grid-cols-2 gap-2 mt-2">
                             <button 
                                onClick={() => handleAction('edit')}
                                disabled={!image}
                                className="w-full py-3 bg-indigo-900/50 text-indigo-300 hover:text-white hover:bg-indigo-800 rounded text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <MagicIcon /> Edit
                            </button>
                             <button 
                                onClick={() => handleAction('glyph')}
                                disabled={!image}
                                className="w-full py-3 bg-green-900/30 text-green-400 hover:text-white hover:bg-green-800 rounded text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <GlyphIcon /> Glyph
                            </button>
                        </div>
                    </div>
                 </div>
            </div>
        </div>
    );
};

export default DitheringStudio;
