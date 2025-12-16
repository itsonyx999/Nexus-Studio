
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { DownloadIcon } from './icons/DownloadIcon';
import { PhotoIcon } from './icons/PhotoIcon';
import { MagicIcon } from './icons/MagicIcon';

// Character Sets
const CHAR_SETS = {
    standard: "   .:-i|=+%O#@",
    simple: " .:-=+*#%@",
    geometric: " ░▒▓█◆❖✚·",
    blocks: " ▂▃▄▅▆▇█",
    binary: "01 ",
    hex: "0123456789ABCDEF ",
    custom: ""
};

// Palettes (Imported from ImageEditor)
const paletteGroups = {
    'Standard': {
        image: null, // Special case handled elsewhere usually, but here we treat 'original' as image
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
        cyberpunkPalette: [[0,0,0], [255,0,255], [0,255,255], [255,255,0], [255,0,0], [0,255,0], [0,0,255], [255,255,255], [128,0,128]],
        matrixPalette: [[0,0,0], [0,255,0], [0,128,0], [0,64,0], [0,32,0], [0,16,0], [0,8,0], [255,255,255]],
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

type CharSetKey = keyof typeof CHAR_SETS;
type ResolutionMode = 'source' | '480p' | '1080p' | '2k' | '4k' | '8k';
type MediaType = 'video' | 'image' | null;

const RESOLUTION_LONG_SIDES: Record<string, number> = {
    '480p': 854,
    '1080p': 1920,
    '2k': 2560,
    '4k': 3840,
    '8k': 7680
};

function findClosestColor(color: [number, number, number], palette: number[][]): [number, number, number] {
    let minDist = Infinity;
    let best = palette[0] as [number, number, number];
    
    for(let i=0; i < palette.length; i++) {
        const p = palette[i];
        const dist = (color[0]-p[0])**2 + (color[1]-p[1])**2 + (color[2]-p[2])**2;
        if(dist < minDist) {
            minDist = dist;
            best = p as [number, number, number];
            if(minDist === 0) return best;
        }
    }
    return best;
}

interface GlyphVideoProcessorProps {
    onEditImage?: (file: File) => void;
    initialFile?: File | null;
}

const GlyphVideoProcessor: React.FC<GlyphVideoProcessorProps> = ({ onEditImage, initialFile }) => {
    // --- State ---
    const [mediaType, setMediaType] = useState<MediaType>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    
    // Appearance
    const [fontSize, setFontSize] = useState(12);
    const [isEditingFontSize, setIsEditingFontSize] = useState(false);
    const [charSetKey, setCharSetKey] = useState<CharSetKey>('geometric');
    const [customChars, setCustomChars] = useState(" #");
    const [styleMode, setStyleMode] = useState<string>('original'); // Was colorMode
    const [bgColor, setBgColor] = useState('#000000');
    
    // Adjustments
    const [brightness, setBrightness] = useState(100); // %
    const [contrast, setContrast] = useState(100); // %
    const [invert, setInvert] = useState(false);
    const [scanlines, setScanlines] = useState(false);
    const [scanlineOpacity, setScanlineOpacity] = useState(0.3);

    // Video / Output
    const [fileData, setFileData] = useState<File | null>(null);
    const [videoDuration, setVideoDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [recordingProgress, setRecordingProgress] = useState(0);
    const [resolutionMode, setResolutionMode] = useState<ResolutionMode>('source');
    const [outputFps, setOutputFps] = useState(60);
    const [isLooping, setIsLooping] = useState(true);

    // --- Refs ---
    const videoRef = useRef<HTMLVideoElement>(null);
    const imgRef = useRef<HTMLImageElement>(null); // New: for static images
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationRef = useRef<number>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const audioContextRef = useRef<AudioContext | null>(null);
    const audioDestNodeRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    const audioSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
    const tempCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const lutRef = useRef<Uint8Array>(new Uint8Array(256));

    // --- Derived ---
    const activeCharSet = charSetKey === 'custom' ? customChars : CHAR_SETS[charSetKey];

    // --- Effects ---

    // Handle initial file passed from props
    useEffect(() => {
        if (initialFile) {
            handleFileLoad(initialFile);
        }
    }, [initialFile]);

    // Update Lookup Table (LUT) for Brightness/Contrast
    useEffect(() => {
        const lut = lutRef.current;
        for (let i = 0; i < 256; i++) {
            let val = i;
            // Contrast
            const cFactor = contrast / 100;
            val = (val - 128) * cFactor + 128;
            // Brightness
            const bFactor = brightness / 100;
            val *= bFactor;
            // Invert
            if (invert) val = 255 - val;
            
            lut[i] = Math.max(0, Math.min(255, val));
        }
    }, [brightness, contrast, invert]);

    // Setup Audio Context
    const setupAudio = useCallback(() => {
        if (mediaType !== 'video' || !videoRef.current) return;
        try {
            if (!audioContextRef.current) {
                audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            }
            const ctx = audioContextRef.current;

            // Resume context if suspended
            if (ctx.state === 'suspended') {
                ctx.resume();
            }

            if (!audioDestNodeRef.current) {
                audioDestNodeRef.current = ctx.createMediaStreamDestination();
            }

            if (!audioSourceNodeRef.current) {
                // This can only be called once per element
                const source = ctx.createMediaElementSource(videoRef.current);
                audioSourceNodeRef.current = source;
                
                // Connect to recorder destination
                if (audioDestNodeRef.current) {
                    source.connect(audioDestNodeRef.current);
                }
                
                // Connect to speakers so user can hear during playback
                source.connect(ctx.destination);
            }
        } catch (e) {
            console.warn("Audio setup issue:", e);
        }
    }, [mediaType]);

    // Handle Canvas Resizing
    const updateCanvasSize = useCallback(() => {
        if (!canvasRef.current) return;
        let sourceW = 0;
        let sourceH = 0;

        if (mediaType === 'video' && videoRef.current) {
            sourceW = videoRef.current.videoWidth;
            sourceH = videoRef.current.videoHeight;
        } else if (mediaType === 'image' && imgRef.current) {
            sourceW = imgRef.current.naturalWidth;
            sourceH = imgRef.current.naturalHeight;
        }

        if (sourceW === 0 || sourceH === 0) return;

        let targetW = sourceW;
        let targetH = sourceH;

        if (resolutionMode !== 'source') {
            const longSide = RESOLUTION_LONG_SIDES[resolutionMode];
            if (longSide) {
                const ratio = sourceW / sourceH;
                
                if (ratio >= 1) {
                    // Landscape (or square)
                    targetW = longSide;
                    targetH = longSide / ratio;
                } else {
                    // Portrait: Fix height to longSide, calculate width
                    targetH = longSide;
                    targetW = longSide * ratio;
                }
            }
        }

        // Ensure integer dimensions
        targetW = Math.floor(targetW);
        targetH = Math.floor(targetH);

        const canvas = canvasRef.current;
        if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
        }
        
        // Trigger a render
        requestAnimationFrame(renderAscii);
    }, [resolutionMode, mediaType]);

    useEffect(() => {
        updateCanvasSize();
    }, [updateCanvasSize]);

    // --- Render Logic ---

    const renderAscii = () => {
        if (!canvasRef.current) return;
        
        let sourceElement: CanvasImageSource | null = null;
        if (mediaType === 'video' && videoRef.current) sourceElement = videoRef.current;
        if (mediaType === 'image' && imgRef.current) sourceElement = imgRef.current;

        if (!sourceElement) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        const w = canvas.width;
        const h = canvas.height;
        const fs = fontSize;

        // 1. Clear Background
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);

        // 2. Grid Calculations (Square Grid for Geometric consistency)
        // Use Math.floor to ensure no partial characters at edges
        const cols = Math.floor(w / fs);
        const rows = Math.floor(h / fs);
        
        // Calculate Margins to center the grid
        const usedW = cols * fs;
        const usedH = rows * fs;
        const marginX = Math.floor((w - usedW) / 2);
        const marginY = Math.floor((h - usedH) / 2);

        // 3. Draw Source to temp canvas (Downscale)
        if (!tempCanvasRef.current) {
            tempCanvasRef.current = document.createElement('canvas');
        }
        const tempCanvas = tempCanvasRef.current;
        // Resize temp canvas to match grid dimensions
        if (tempCanvas.width !== cols || tempCanvas.height !== rows) {
             tempCanvas.width = cols;
             tempCanvas.height = rows;
        }
        
        const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
        if (!tempCtx) return;

        // Draw source to small grid
        tempCtx.drawImage(sourceElement, 0, 0, cols, rows);
        const frameData = tempCtx.getImageData(0, 0, cols, rows).data;

        // 4. Setup Font
        ctx.font = `bold ${fs}px "JetBrains Mono", monospace`;
        // Use center/middle alignment for perfect grid placement
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const chars = activeCharSet;
        const len = chars.length;
        const lut = lutRef.current;

        // Pre-fetch palette if applicable to avoid lookup inside loop
        let currentPalette: number[][] | null = null;
        if (styleMode !== 'original' && styleMode !== 'matrix' && styleMode !== 'cyber' && styleMode !== 'bw' && flattenedPalettes[styleMode]) {
             currentPalette = flattenedPalettes[styleMode];
        }

        // 5. Pixel Loop
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const index = (y * cols + x) * 4;
                
                // LUT Transform
                const r = lut[frameData[index]];
                const g = lut[frameData[index + 1]];
                const b = lut[frameData[index + 2]];

                // Perceived Brightness
                const brightnessVal = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
                
                const charIndex = Math.floor(brightnessVal * (len - 1));
                const char = chars[charIndex] || chars[len-1];

                let fillStyle = `rgb(${r},${g},${b})`;

                if (styleMode === 'matrix') {
                    const greenVal = Math.floor(brightnessVal * 255);
                    fillStyle = `rgb(0, ${greenVal}, 0)`;
                    if(brightnessVal > 0.8) fillStyle = '#fff'; 
                } else if (styleMode === 'cyber') {
                    if(brightnessVal > 0.7) fillStyle = '#F0F'; 
                    else if(brightnessVal > 0.4) fillStyle = '#0FF';
                    else fillStyle = `rgb(0, 0, ${b + 50})`;
                } else if (styleMode === 'bw') {
                    const gray = Math.floor(brightnessVal * 255);
                    fillStyle = `rgb(${gray},${gray},${gray})`;
                } else if (currentPalette) {
                    // Nearest Neighbor Palette Matching
                    const closest = findClosestColor([r,g,b], currentPalette);
                    fillStyle = `rgb(${closest[0]},${closest[1]},${closest[2]})`;
                }

                ctx.fillStyle = fillStyle;
                
                // Calculate Center Position
                const posX = marginX + x * fs + fs / 2;
                const posY = marginY + y * fs + fs / 2;

                ctx.fillText(char, posX, posY);
            }
        }

        // 6. Scanlines Effect
        if (scanlines) {
            ctx.fillStyle = `rgba(0,0,0,${scanlineOpacity})`;
            for (let i = 0; i < h; i += 4) {
                ctx.fillRect(0, i, w, 2);
            }
        }
    };

    // --- Animation Loop ---

    const processFrame = useCallback(() => {
        // Always request next frame to keep loop alive for UI updates/effects
        // If media is missing, just loop.
        if (!fileData) {
             animationRef.current = requestAnimationFrame(processFrame);
             return;
        }
        
        if (mediaType === 'video' && videoRef.current) {
            const video = videoRef.current;
            // If ended
            if (video.ended) {
                if (isLooping) {
                    video.currentTime = 0;
                    video.play();
                } else {
                    setIsPlaying(false);
                    if (isRecording) stopRecording();
                }
            }
            if (!video.paused) {
                setCurrentTime(video.currentTime);
            }
            if (isRecording && videoDuration > 0) {
                setRecordingProgress((video.currentTime / videoDuration) * 100);
            }
        }

        renderAscii();
        animationRef.current = requestAnimationFrame(processFrame);
    }, [isRecording, videoDuration, fontSize, styleMode, bgColor, activeCharSet, brightness, contrast, invert, scanlines, scanlineOpacity, isLooping, mediaType, fileData]);

    // Start/Stop Loop
    useEffect(() => {
        animationRef.current = requestAnimationFrame(processFrame);
        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [processFrame]);


    // --- Handlers ---
    
    const handleFileLoad = (file: File) => {
        const url = URL.createObjectURL(file);
        setFileData(file);
        setIsPlaying(false);
        setRecordingProgress(0);
        
        if (file.type.startsWith('image/')) {
            setMediaType('image');
            if (imgRef.current) {
                imgRef.current.onload = () => {
                    updateCanvasSize();
                };
                imgRef.current.src = url;
            }
            // Hide video timeline related stuff
            setVideoDuration(0);
            setCurrentTime(0);
        } else if (file.type.startsWith('video/')) {
            setMediaType('video');
            if (videoRef.current) {
                videoRef.current.src = url;
                videoRef.current.load();
                
                videoRef.current.onloadedmetadata = () => {
                    if (!videoRef.current) return;
                    setVideoDuration(videoRef.current.duration);
                    updateCanvasSize();
                    setupAudio();
                    // Auto-play
                    videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
                };
            }
        }
    }

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        handleFileLoad(file);
    };

    const togglePlay = () => {
        if (mediaType !== 'video' || !videoRef.current) return;
        if (videoRef.current.paused) {
            videoRef.current.play().then(() => setIsPlaying(true));
        } else {
            videoRef.current.pause();
            setIsPlaying(false);
        }
    };

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (mediaType !== 'video' || !videoRef.current) return;
        const time = parseFloat(e.target.value);
        videoRef.current.currentTime = time;
        setCurrentTime(time);
        requestAnimationFrame(renderAscii);
    };

    const startRecording = () => {
        if (!canvasRef.current) return;
        
        // Restart video for full recording if video
        if (mediaType === 'video' && videoRef.current) {
            videoRef.current.currentTime = 0;
            videoRef.current.play().then(() => setIsPlaying(true));
        }

        // Capture Stream
        const canvasStream = canvasRef.current.captureStream(outputFps); 
        
        // Add Audio if available and is video
        if (mediaType === 'video' && audioDestNodeRef.current) {
            const audioTracks = audioDestNodeRef.current.stream.getAudioTracks();
            if (audioTracks.length > 0) {
                canvasStream.addTrack(audioTracks[0]);
            }
        }

        // Determine MIME type and Bitrate
        const bps = 25000000; 
        
        let mimeType = 'video/webm;codecs=vp9';
        if (MediaRecorder.isTypeSupported('video/mp4')) {
            mimeType = 'video/mp4';
        } else if (!MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
            mimeType = 'video/webm';
        }

        const options: MediaRecorderOptions = {
             mimeType: mimeType,
             videoBitsPerSecond: bps
        };

        recordedChunksRef.current = [];
        try {
            const mediaRecorder = new MediaRecorder(canvasStream, options);
            mediaRecorderRef.current = mediaRecorder;
            
            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    recordedChunksRef.current.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                exportVideoBlob(mediaRecorder.mimeType);
            };

            // Request data every 1s
            mediaRecorder.start(1000); 
            setIsRecording(true);
        } catch (e) {
            console.error("Recording failed", e);
            alert("Recording failed to start. Browser might not support this format.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            if (mediaType === 'video' && videoRef.current) {
                videoRef.current.pause();
                setIsPlaying(false);
            }
        }
    };

    const exportVideoBlob = (mimeType: string) => {
        if (recordedChunksRef.current.length === 0) return;

        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        a.download = `glyph_render_${Date.now()}.${ext}`;
        
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            setRecordingProgress(0);
        }, 100);
    };

    const exportFrame = () => {
        if (!canvasRef.current) return;
        const url = canvasRef.current.toDataURL('image/png', 1.0);
        const a = document.createElement('a');
        a.href = url;
        a.download = `glyph_frame_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const handleSendToEdit = () => {
        if (!canvasRef.current || !onEditImage) return;
        
        // Convert canvas to blob
        canvasRef.current.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `glyph_edit_${Date.now()}.png`, { type: 'image/png' });
                onEditImage(file);
            }
        }, 'image/png', 1.0);
    };

    const formatTime = (seconds: number) => {
        if (!isFinite(seconds)) return "00:00";
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    return (
        <div className="flex flex-col-reverse lg:flex-row h-full bg-[#050505] text-[#e0e0e0] font-mono w-full overflow-hidden">
             <style>{`
                @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;800&display=swap');
                .font-mono { font-family: 'JetBrains Mono', monospace; }
                ::-webkit-scrollbar { width: 8px; height: 8px; }
                ::-webkit-scrollbar-track { background: #1a1a1a; }
                ::-webkit-scrollbar-thumb { background: #333; border-radius: 4px; }
                ::-webkit-scrollbar-thumb:hover { background: #4ade80; }
                .active-control { border-color: #4ade80; background: rgba(74, 222, 128, 0.1); color: #4ade80; }
                input[type="range"] { -webkit-appearance: none; background: transparent; cursor: pointer; }
                input[type="range"]::-webkit-slider-thumb {
                    -webkit-appearance: none; height: 12px; width: 12px; border-radius: 50%;
                    background: #4ade80; margin-top: -4px; box-shadow: 0 0 5px #4ade80;
                }
                input[type="range"]::-webkit-slider-runnable-track {
                    width: 100%; height: 4px; background: #333; border-radius: 2px;
                }
            `}</style>

            {/* Controls Sidebar */}
            <aside className="w-full lg:w-96 bg-[#0a0a0a] border-t lg:border-t-0 lg:border-r border-gray-800 flex flex-col h-auto lg:h-full shrink-0 z-20 overflow-y-auto max-h-[50vh] lg:max-h-full">
                <div className="p-5 border-b border-gray-800 flex items-center gap-3 shrink-0">
                     <div className="w-8 h-8 bg-green-500 rotate-45 flex items-center justify-center shadow-[0_0_15px_#4ade80]">
                        <span className="text-black font-bold -rotate-45">G</span>
                    </div>
                    <h1 className="text-xl font-bold tracking-wider text-green-400">GLYPH<span className="text-white">FX</span></h1>
                </div>

                <div className="p-5 border-b border-gray-800 shrink-0">
                    <label className="block w-full h-20 border-2 border-dashed border-gray-700 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-green-500 hover:bg-green-500/5 transition-all group relative overflow-hidden">
                        <input type="file" accept="video/*,image/*" onChange={handleFileUpload} className="hidden" />
                        <div className="text-gray-400 group-hover:text-green-400 z-10 flex flex-col items-center">
                            <span className="text-xs font-bold uppercase tracking-widest">
                                {fileData ? 'Change File' : 'Import Media'}
                            </span>
                            <span className="text-[10px] text-gray-600 uppercase tracking-widest mt-1">
                                Video or Image
                            </span>
                        </div>
                    </label>
                    {fileData && <div className="mt-2 text-xs text-green-500 text-center truncate px-2">{fileData.name}</div>}
                </div>

                <div className="p-5 space-y-8 overflow-y-auto flex-1">
                    {/* Style Section */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span> Style
                        </h3>
                        
                        <div>
                            <label className="text-xs text-gray-400 mb-1 block">Color Mode</label>
                            <select 
                                value={styleMode}
                                onChange={(e) => setStyleMode(e.target.value)}
                                className="w-full bg-[#151515] border border-gray-700 rounded px-3 py-2 text-xs text-gray-300 focus:border-green-500 focus:outline-none"
                            >
                                <optgroup label="Procedural / Math">
                                    <option value="original">Original Color</option>
                                    <option value="matrix">Matrix Code (Green)</option>
                                    <option value="cyber">Cyberpunk (Procedural)</option>
                                    <option value="bw">Grayscale (Math)</option>
                                </optgroup>
                                {Object.entries(paletteGroups).map(([groupLabel, palettes]) => (
                                    <optgroup label={groupLabel} key={groupLabel}>
                                        {Object.keys(palettes).map(p => (
                                            <option key={p} value={p}>
                                                {p.replace(/([A-Z])/g, ' $1').replace(/([0-9]+)/g, ' $1').replace(/^./, (str) => str.toUpperCase())}
                                            </option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="text-xs text-gray-400 mb-1 block">Char Set</label>
                            <select 
                                value={charSetKey}
                                onChange={(e) => setCharSetKey(e.target.value as CharSetKey)}
                                className="w-full bg-[#151515] border border-gray-700 rounded px-3 py-2 text-xs text-gray-300 focus:border-green-500 focus:outline-none"
                            >
                                <option value="geometric">Geometric (Best)</option>
                                <option value="blocks">Solid Blocks</option>
                                <option value="standard">ASCII Standard</option>
                                <option value="binary">Binary</option>
                                <option value="custom">Custom...</option>
                            </select>
                            {charSetKey === 'custom' && (
                                <input type="text" value={customChars} onChange={(e) => setCustomChars(e.target.value)} className="mt-2 w-full bg-[#151515] border border-gray-700 rounded px-3 py-1 text-xs text-white" />
                            )}
                        </div>

                        <div>
                            <div className="flex justify-between mb-1">
                                <label className="text-xs text-gray-400">Char Size</label>
                                {isEditingFontSize ? (
                                    <input 
                                        type="number" 
                                        className="text-xs bg-[#151515] text-green-400 border border-green-500 w-16 rounded px-1"
                                        value={fontSize}
                                        onChange={(e) => setFontSize(Math.max(1, parseInt(e.target.value) || 1))}
                                        onBlur={() => setIsEditingFontSize(false)}
                                        onKeyDown={(e) => { if(e.key === 'Enter') setIsEditingFontSize(false); }}
                                        autoFocus
                                    />
                                ) : (
                                    <span 
                                        className="text-xs text-green-400 cursor-pointer hover:underline hover:text-green-300"
                                        onDoubleClick={() => setIsEditingFontSize(true)}
                                        title="Double click to edit"
                                    >
                                        {fontSize}px
                                    </span>
                                )}
                            </div>
                            <input type="range" min="2" max="128" value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value))} className="w-full" />
                        </div>
                    </div>

                    {/* Adjustments Section */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full"></span> Adjustments
                        </h3>
                        
                        <div className="space-y-3">
                            <div>
                                <div className="flex justify-between mb-1">
                                    <label className="text-xs text-gray-400">Brightness</label>
                                    <span className="text-xs text-green-400">{brightness}%</span>
                                </div>
                                <input type="range" min="0" max="200" value={brightness} onChange={(e) => setBrightness(parseInt(e.target.value))} className="w-full" />
                            </div>
                            <div>
                                <div className="flex justify-between mb-1">
                                    <label className="text-xs text-gray-400">Contrast</label>
                                    <span className="text-xs text-green-400">{contrast}%</span>
                                </div>
                                <input type="range" min="0" max="200" value={contrast} onChange={(e) => setContrast(parseInt(e.target.value))} className="w-full" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <button onClick={() => setInvert(!invert)} className={`py-2 text-xs border border-gray-700 rounded transition-colors ${invert ? 'active-control' : 'text-gray-400 hover:text-white'}`}>
                                Invert Colors
                            </button>
                            <button onClick={() => setScanlines(!scanlines)} className={`py-2 text-xs border border-gray-700 rounded transition-colors ${scanlines ? 'active-control' : 'text-gray-400 hover:text-white'}`}>
                                Scanlines
                            </button>
                        </div>
                        
                        {scanlines && (
                            <div>
                                <label className="text-xs text-gray-400 mb-1 block">Scanline Opacity</label>
                                <input type="range" min="0" max="1" step="0.05" value={scanlineOpacity} onChange={(e) => setScanlineOpacity(parseFloat(e.target.value))} className="w-full" />
                            </div>
                        )}
                    </div>

                    {/* Output Section */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-purple-500 rounded-full"></span> Output
                        </h3>

                        <div>
                            <label className="text-xs text-gray-400 mb-1 block">Export Resolution</label>
                            <select 
                                value={resolutionMode}
                                onChange={(e) => setResolutionMode(e.target.value as ResolutionMode)}
                                className="w-full bg-[#151515] border border-gray-700 rounded px-3 py-2 text-xs text-gray-300 focus:border-green-500 focus:outline-none"
                            >
                                <option value="source">Match Source</option>
                                <option value="480p">480p (SD)</option>
                                <option value="1080p">1080p (FHD)</option>
                                <option value="2k">2K (QHD)</option>
                                <option value="4k">4K (UHD)</option>
                                <option value="8k">8K (UHD)</option>
                            </select>
                        </div>
                        
                        {mediaType === 'video' && (
                            <div>
                                <label className="text-xs text-gray-400 mb-1 block">Output FPS</label>
                                <input 
                                    type="number" 
                                    min="1" 
                                    max="120" 
                                    value={outputFps} 
                                    onChange={(e) => setOutputFps(parseInt(e.target.value) || 30)}
                                    className="w-full bg-[#151515] border border-gray-700 rounded px-3 py-2 text-xs text-gray-300 focus:border-green-500 focus:outline-none"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer / Playback */}
                <div className="p-5 border-t border-gray-800 bg-black/40 shrink-0 space-y-4">
                    {mediaType === 'video' && (
                        <>
                            <div>
                                <div className="flex justify-between items-end mb-1">
                                     <span className="text-xs font-bold text-gray-400">TIMELINE</span>
                                     <span className="text-[10px] text-gray-500 font-mono">{formatTime(currentTime)} / {formatTime(videoDuration)}</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max={videoDuration || 100} 
                                    step="0.05"
                                    value={currentTime} 
                                    onChange={handleSeek}
                                    disabled={!fileData}
                                    className="w-full h-1.5 bg-gray-800 rounded-full appearance-none cursor-pointer accent-green-500"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <button 
                                    onClick={togglePlay} 
                                    disabled={!fileData} 
                                    className={`py-3 rounded font-bold text-xs uppercase tracking-wider transition-colors ${isPlaying ? 'bg-gray-800 text-red-400 hover:bg-gray-700' : 'bg-gray-800 text-green-400 hover:bg-gray-700'}`}
                                >
                                    {isPlaying ? 'Pause' : 'Play'}
                                </button>
                                 <button 
                                    onClick={isRecording ? stopRecording : startRecording}
                                    disabled={!fileData}
                                    className={`py-3 rounded font-bold text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 ${isRecording ? 'bg-red-600 text-white animate-pulse' : 'bg-green-600 text-white hover:bg-green-500'}`}
                                >
                                    {isRecording ? 'Stop Rec' : 'Record Video'}
                                </button>
                            </div>
                            
                            <div className="flex justify-center">
                                <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer hover:text-gray-300">
                                    <input type="checkbox" checked={isLooping} onChange={(e) => setIsLooping(e.target.checked)} className="rounded bg-gray-800 border-gray-600 text-green-500 focus:ring-0" />
                                    Loop Playback
                                </label>
                            </div>
                        </>
                    )}
                    
                    {/* Action Buttons for Image (and Video) */}
                    <div className={`grid ${mediaType === 'video' ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                         <button 
                            onClick={handleSendToEdit}
                            disabled={!fileData}
                            className="w-full py-3 bg-indigo-900/50 text-indigo-300 hover:text-white hover:bg-indigo-800 rounded text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <MagicIcon /> Edit Image
                        </button>

                        {(mediaType !== 'video' || mediaType === 'video') && (
                             <button 
                                onClick={exportFrame}
                                disabled={!fileData}
                                className={`w-full py-3 bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700 rounded text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${mediaType !== 'video' ? 'mt-2' : ''}`}
                            >
                                <PhotoIcon className="w-4 h-4" /> Export PNG
                            </button>
                        )}
                    </div>
                </div>
            </aside>

            {/* Main Canvas Area */}
            <div className="flex-1 bg-[#050505] relative flex items-center justify-center p-4 lg:p-8 overflow-hidden min-h-[40vh] lg:min-h-auto">
                <div className="relative shadow-2xl shadow-green-900/10 max-w-full max-h-full flex items-center justify-center">
                    <canvas ref={canvasRef} className="max-w-full max-h-[50vh] lg:max-h-[85vh] object-contain"></canvas>
                    {/* Hidden Media Elements */}
                    <video 
                        ref={videoRef} 
                        className="hidden" 
                        playsInline 
                        crossOrigin="anonymous"
                        loop={isLooping}
                    />
                    <img 
                        ref={imgRef}
                        className="hidden"
                        crossOrigin="anonymous"
                        alt="source"
                    />
                    
                    {!fileData && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-700 pointer-events-none">
                             <div className="mb-4 opacity-20 animate-pulse">
                                <DownloadIcon /> 
                             </div>
                             <p className="text-sm uppercase tracking-widest opacity-50">Import Media to Begin</p>
                        </div>
                    )}
                </div>
                
                {/* Recording Overlay */}
                {isRecording && (
                    <div className="absolute top-6 right-6 bg-red-500/90 text-white px-3 py-1 rounded-full text-xs font-bold tracking-wider animate-pulse shadow-lg z-30 flex items-center gap-2">
                        <span className="w-2 h-2 bg-white rounded-full"></span> REC
                    </div>
                )}
            </div>
        </div>
    );
};

export default GlyphVideoProcessor;
