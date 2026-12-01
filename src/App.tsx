import React, { useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import Portals from './components/Portals';
import IPCIdentifier from './components/IPCIdentifier';
import Chatbot from './components/Chatbot';
import JudgePortal from './components/JudgePortal';
import PrisonerPortal from './components/PrisonerPortal';
import LawyerPortal from './components/LawyerPortal';
import AdminPortal from './components/AdminPortal';
import Footer from './components/Footer';
import BailProcess from './components/BailProcess';

function App() {
  const [language, setLanguage] = useState('en');
  const [currentView, setCurrentView] = useState('home');

  const handleBack = () => {
    setCurrentView('home');
  };

  const handleNavigate = (view: string) => {
    setCurrentView(view);
  };

  const handlePortalSelect = (portal: string) => {
    if (portal !== 'home') {
      window.open(`#${portal}`, '_blank');
    }
    setCurrentView(portal);
  };

  if (currentView === 'judge') {
    return (
      <JudgePortal
        onBack={handleBack}
        language={language}
      />
    );
  }

  if (currentView === 'prisoner') {
    return (
      <PrisonerPortal
        onBack={handleBack}
        language={language}
      />
    );
  }

  if (currentView === 'lawyer') {
    return (
      <LawyerPortal
        onBack={handleBack}
        language={language}
      />
    );
  }

  if (currentView === 'admin') {
    return (
      <AdminPortal
        onBack={handleBack}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header
        language={language}
        onLanguageChange={setLanguage}
        onNavigate={handleNavigate}
        currentView={currentView}
      />
      <Hero language={language} />
      <Portals
        language={language}
        onPortalSelect={handlePortalSelect}
      />
      <IPCIdentifier language={language} />
      <BailProcess language={language} />
      <Chatbot language={language} />
      <Footer language={language} />
    </div>
  );
}

export default App;
