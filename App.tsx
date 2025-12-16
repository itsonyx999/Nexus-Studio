
import React, { useState } from 'react';
import { AppView } from './types';
import Header from './components/Header';
import ImageGenerator from './components/ImageGenerator';
import ImageEditor from './components/ImageEditor';
import VideoGenerator from './components/VideoGenerator';
import GlyphVideoProcessor from './components/GlyphVideoProcessor';
import DitheringStudio from './components/DitheringStudio';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.EDIT_IMAGE);
  const [imageToEdit, setImageToEdit] = useState<File | null>(null);
  const [glyphImage, setGlyphImage] = useState<File | null>(null);

  const handleEditGeneratedImage = (file: File) => {
    setImageToEdit(file);
    setCurrentView(AppView.EDIT_IMAGE);
  };

  const handleGlyphifyImage = (file: File) => {
    setGlyphImage(file);
    setCurrentView(AppView.GLYPH_PROCESSOR);
  };

  const renderView = () => {
    switch (currentView) {
      case AppView.GENERATE_IMAGE:
        return <ImageGenerator onEditImage={handleEditGeneratedImage} />;
      case AppView.EDIT_IMAGE:
        return <ImageEditor initialImage={imageToEdit} onInitialImageHandled={() => setImageToEdit(null)} />;
      case AppView.GENERATE_VIDEO:
        return <VideoGenerator />;
      case AppView.GLYPH_PROCESSOR:
        return <GlyphVideoProcessor onEditImage={handleEditGeneratedImage} initialFile={glyphImage} />;
      case AppView.DITHER_STUDIO:
        return <DitheringStudio onEditImage={handleEditGeneratedImage} onGlyphify={handleGlyphifyImage} />;
      default:
        return <ImageEditor />;
    }
  };

  const isFullWidthView = currentView === AppView.GLYPH_PROCESSOR || currentView === AppView.DITHER_STUDIO;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans flex flex-col">
      <Header currentView={currentView} setCurrentView={setCurrentView} />
      <main className={`${isFullWidthView ? 'p-0 flex-grow flex flex-col' : 'p-4 sm:p-6 lg:p-8 flex-grow'}`}>
        <div className={`${isFullWidthView ? 'h-full flex-grow flex flex-col' : 'max-w-7xl mx-auto'}`}>
          {renderView()}
        </div>
      </main>
    </div>
  );
};

export default App;