
import React from 'react';
import { AppView } from '../types';
import { MagicIcon } from './icons/MagicIcon';
import { PhotoIcon } from './icons/PhotoIcon';
import { VideoIcon } from './icons/VideoIcon';
import { GlyphIcon } from './icons/GlyphIcon';
import { DitherIcon } from './icons/DitherIcon';
import { NexusLogo } from './icons/NexusLogo';

interface HeaderProps {
  currentView: AppView;
  setCurrentView: (view: AppView) => void;
}

const Header: React.FC<HeaderProps> = ({ currentView, setCurrentView }) => {
  const navItems = [
    { id: AppView.EDIT_IMAGE, label: 'Edit Image', icon: <MagicIcon /> },
    { id: AppView.GENERATE_IMAGE, label: 'Generate Image', icon: <PhotoIcon /> },
    { id: AppView.GENERATE_VIDEO, label: 'Generate Video', icon: <VideoIcon /> },
    { id: AppView.GLYPH_PROCESSOR, label: 'Glyph FX', icon: <GlyphIcon /> },
    { id: AppView.DITHER_STUDIO, label: 'Dithering', icon: <DitherIcon /> },
  ];

  return (
    <header className="bg-gray-900/80 backdrop-blur-sm sticky top-0 z-10 border-b border-gray-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between h-auto sm:h-20 py-4 sm:py-0">
          <div className="flex items-center mb-4 sm:mb-0">
            <NexusLogo className="w-8 h-8 text-indigo-400 mr-3" />
            <h1 className="text-2xl font-bold text-white">Nexus Studio</h1>
          </div>
          <nav className="flex space-x-2 sm:space-x-4 overflow-x-auto max-w-full pb-2 sm:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center px-3 py-2 text-sm sm:text-base font-medium rounded-md transition-colors duration-200 whitespace-nowrap ${
                  currentView === item.id
                    ? 'bg-indigo-500 text-white'
                    : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                }`}
              >
                <span className="mr-2">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;