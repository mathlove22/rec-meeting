import React, { useState, useEffect, useRef } from 'react';
import { Settings, FileAudio, RotateCcw, AlertTriangle, Download, Info } from 'lucide-react';
import { AudioRecorder } from './components/AudioRecorder';
import { SpeakerTimeline } from './components/SpeakerTimeline';
import { Analytics } from './components/Analytics';
import { TranscriptView } from './components/TranscriptView';
import { SummaryView } from './components/SummaryView';
import { processAudio } from './services/api';
import type { DiarizationResult, ApiSettings, ApiProvider, OutputLanguage } from './services/api';
import './App.css';

export default function App() {
  // Settings & API state
  const [settings, setSettings] = useState<ApiSettings>({
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-2.5-flash',
    language: 'ko',
  });
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Audio Playback states
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Transcription & Analysis Result State
  const [diarizationResult, setDiarizationResult] = useState<DiarizationResult | null>(null);
  const [speakerColors, setSpeakerColors] = useState<{ [key: string]: number }>({});
  
  // UI states
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Load API settings from LocalStorage on mount
  useEffect(() => {
    const savedProvider = localStorage.getItem('voxsplit_provider') as any || 'gemini';
    const savedApiKey = localStorage.getItem('voxsplit_apikey') || '';
    const savedModel = localStorage.getItem('voxsplit_model') || 
      (savedProvider === 'gemini' ? 'gemini-2.5-flash' : 'google/gemini-2.5-flash');
    const savedLanguage = localStorage.getItem('voxsplit_language') as OutputLanguage || 'ko';

    setSettings({
      provider: savedProvider,
      apiKey: savedApiKey,
      model: savedModel,
      language: savedLanguage,
    });

    // If API Key is missing, prompt user immediately
    if (!savedApiKey) {
      setShowSettingsModal(true);
    }
  }, []);

  // Map speaker colors when result changes
  useEffect(() => {
    if (diarizationResult) {
      const colors: { [key: string]: number } = {};
      diarizationResult.speakers.forEach((speaker, index) => {
        colors[speaker] = index % 6; // we have 6 color classes defined in CSS
      });
      setSpeakerColors(colors);
    }
  }, [diarizationResult]);

  // Audio elements sync tick
  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setTotalDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
      audioRef.current.play().catch(() => {}); // start playing when seeked
    }
  };

  // Process Recording or File Upload
  const handleAudioReady = async (blob: Blob, base64: string, mimeType: string) => {
    if (!settings.apiKey) {
      setError('API Key가 필요합니다. 우측 상단 설정을 클릭하고 API Key를 먼저 저장해 주세요.');
      setShowSettingsModal(true);
      return;
    }

    setIsProcessing(true);
    setError(null);
    setDiarizationResult(null);

    // Create URL for audio player
    const url = URL.createObjectURL(blob);
    setAudioUrl(url);

    // Approximate duration first using recorder timer if it doesn't load immediately
    setProcessingStep('오디오 변환 및 AI 모델 분석 요청 중...');

    try {
      const result = await processAudio(base64, mimeType, settings);
      setDiarizationResult(result);
    } catch (err: any) {
      setError(err.message || '오디오 분석 중 알 수 없는 오류가 발생했습니다.');
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };

  // Edit segment text
  const handleUpdateSegmentText = (id: string, newText: string) => {
    if (!diarizationResult) return;
    const updatedTranscript = diarizationResult.transcript.map((seg) =>
      seg.id === id ? { ...seg, text: newText } : seg
    );
    setDiarizationResult({
      ...diarizationResult,
      transcript: updatedTranscript,
    });
  };

  // Rename speaker globally
  const handleRenameSpeaker = (oldName: string, newName: string) => {
    if (!diarizationResult) return;

    // 1. Update speakers list
    const updatedSpeakers = diarizationResult.speakers.map((s) =>
      s === oldName ? newName : s
    );

    // 2. Update transcripts
    const updatedTranscript = diarizationResult.transcript.map((seg) =>
      seg.speaker === oldName ? { ...seg, speaker: newName } : seg
    );

    // 3. Update summary action items references (if match)
    const updatedActionItems = diarizationResult.summary.actionItems.map((item) => {
      // replace "Review (Speaker 1)" to "Review (Sarah)"
      return item.replace(new RegExp(oldName, 'g'), newName);
    });

    setDiarizationResult({
      speakers: updatedSpeakers,
      transcript: updatedTranscript,
      summary: {
        ...diarizationResult.summary,
        actionItems: updatedActionItems,
      },
    });
  };

  // Save Settings Modal
  const handleSaveSettings = (provider: any, apiKey: string, model: string, language: OutputLanguage) => {
    const key = apiKey.trim();
    const mod = model.trim();
    
    setSettings({ provider, apiKey: key, model: mod, language });
    localStorage.setItem('voxsplit_provider', provider);
    localStorage.setItem('voxsplit_apikey', key);
    localStorage.setItem('voxsplit_model', mod);
    localStorage.setItem('voxsplit_language', language);
    setShowSettingsModal(false);
    setError(null);
  };

  // Reset to record new meeting
  const handleReset = () => {
    if (window.confirm('현재 회의 데이터를 초기화하고 새로 녹음하시겠습니까?')) {
      setDiarizationResult(null);
      setAudioUrl(null);
      setCurrentTime(0);
      setTotalDuration(0);
      setError(null);
    }
  };

  // Export functions
  const handleExportMarkdown = () => {
    if (!diarizationResult) return;

    let mdContent = `# ${diarizationResult.summary.title || '회의 스크립트 & 요약'}\n\n`;
    
    mdContent += `## 📌 개요\n${diarizationResult.summary.overview || '-'}\n\n`;
    
    if (diarizationResult.summary.keyPoints.length > 0) {
      mdContent += `## 💬 주요 논의 사항\n`;
      diarizationResult.summary.keyPoints.forEach((point) => {
        mdContent += `- ${point}\n`;
      });
      mdContent += `\n`;
    }

    if (diarizationResult.summary.actionItems.length > 0) {
      mdContent += `## 🎯 후속 조치 사항 (Action Items)\n`;
      diarizationResult.summary.actionItems.forEach((item) => {
        mdContent += `- [ ] ${item}\n`;
      });
      mdContent += `\n`;
    }

    mdContent += `## 🗣️ 전체 대화 스크립트\n`;
    
    const formatTimeStr = (secs: number) => {
      const mins = Math.floor(secs / 60);
      const s = Math.floor(secs % 60);
      return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    diarizationResult.transcript.forEach((seg) => {
      mdContent += `**${seg.speaker}** (${formatTimeStr(seg.startTime)}): ${seg.text}\n\n`;
    });

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${diarizationResult.summary.title.replace(/\s+/g, '_')}_회의록.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJson = () => {
    if (!diarizationResult) return;

    const dataStr = JSON.stringify(diarizationResult, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${diarizationResult.summary.title.replace(/\s+/g, '_')}_회의록.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo-section">
          <div className="logo-icon">
            <FileAudio size={24} />
          </div>
          <h1>VoxSplit</h1>
        </div>
        <div className="header-actions">
          <button 
            className="btn btn-secondary" 
            onClick={() => setShowSettingsModal(true)}
            title="API 설정"
          >
            <Settings size={18} />
            <span>설정</span>
          </button>
        </div>
      </header>

      {/* Main Grid */}
      <main>
        {/* Error Alert banner */}
        {error && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            color: '#fca5a5',
            fontSize: '0.9rem',
            marginBottom: '1.5rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
            <button 
              className="btn btn-secondary btn-icon" 
              style={{ padding: '4px 8px', fontSize: '0.8rem' }}
              onClick={() => setShowSettingsModal(true)}
            >
              설정 열기
            </button>
          </div>
        )}

        {isProcessing ? (
          /* Analysis Spinner */
          <div className="card loading-overlay">
            <div className="spinner"></div>
            <div className="loading-text">회의 녹음 파일을 분석하고 있습니다...</div>
            <div className="loading-subtext">{processingStep}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1rem', padding: '0.5rem 1rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              <Info size={14} />
              <span>음성 길이에 따라 최대 수십 초가 소요될 수 있습니다.</span>
            </div>
          </div>
        ) : !diarizationResult ? (
          /* Dashboard BEFORE processing (Recording and Help Panel) */
          <div className="dashboard-grid">
            <div className="left-panel">
              <AudioRecorder 
                onAudioReady={handleAudioReady} 
                isProcessing={isProcessing} 
              />
            </div>
            <div className="right-panel">
              <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '3rem 2rem' }}>
                <div style={{ textAlign: 'center', maxWidth: '480px', margin: '0 auto' }}>
                  <div style={{ display: 'inline-flex', padding: '1rem', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--color-primary)', marginBottom: '1.5rem' }}>
                    <FileAudio size={48} />
                  </div>
                  <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', fontWeight: 700, marginBottom: '1rem' }}>
                    AI 화자 인식을 탑재한 회의 요약 비서
                  </h2>
                  <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.6, fontSize: '0.95rem', marginBottom: '2rem' }}>
                    회의를 녹음하거나 기존 음성 파일을 업로드하면, AI가 목소리의 미세한 차이를 기반으로 화자(Speaker 1, 2)를 분리하고 텍스트로 변환해 줍니다. 전체 요약 및 할 일 카드까지 한 번에 받아보세요!
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', textAlign: 'left', padding: '1.25rem', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-text-sub)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>동작 방식 가이드:</div>
                    <div style={{ fontSize: '0.9rem', color: 'var(--color-text-sub)' }}>
                      1. 우측 상단의 <strong>설정</strong>을 클릭하고 API Key를 입력하세요. (구글 제미나이 또는 오픈라우터)
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'var(--color-text-sub)' }}>
                      2. 오디오를 녹음하거나 파일을 드래그하면 AI가 텍스트 변환과 화자 구분을 시작합니다.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Dashboard AFTER processing (Active Interactive Transcript Workspace) */
          <div className="dashboard-grid">
            {/* Left Panel: Audio Player, Analytics, Actions */}
            <div className="left-panel">
              {/* Audio Player Card */}
              <div className="card">
                <div className="card-title">
                  <FileAudio size={20} />
                  <span>회의 재생 컨트롤</span>
                </div>
                <div className="player-container">
                  {audioUrl && (
                    <audio
                      ref={audioRef}
                      src={audioUrl}
                      onTimeUpdate={handleTimeUpdate}
                      onLoadedMetadata={handleLoadedMetadata}
                      controls
                      className="audio-element"
                    />
                  )}
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <button className="btn btn-secondary" onClick={handleExportMarkdown}>
                      <Download size={16} />
                      <span>Markdown 다운로드</span>
                    </button>
                    <button className="btn btn-secondary" onClick={handleExportJson}>
                      <Download size={16} />
                      <span>JSON 다운로드</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Talk Time Analytics Card */}
              <Analytics 
                transcript={diarizationResult.transcript} 
                speakerColors={speakerColors} 
              />

              {/* Reset Section */}
              <div className="card" style={{ padding: '1rem', display: 'flex', justifyContent: 'center' }}>
                <button className="btn btn-danger" onClick={handleReset} style={{ width: '100%' }}>
                  <RotateCcw size={16} />
                  <span>새 회의 시작하기</span>
                </button>
              </div>
            </div>

            {/* Right Panel: Timeline, Transcript, Summary */}
            <div className="right-panel">
              {/* Speaker Timeline Track */}
              <SpeakerTimeline
                transcript={diarizationResult.transcript}
                totalDuration={totalDuration}
                currentTime={currentTime}
                onSeek={handleSeek}
                speakerColors={speakerColors}
              />

              {/* Interactive Transcript Viewer */}
              <TranscriptView
                transcript={diarizationResult.transcript}
                currentTime={currentTime}
                onSegmentClick={handleSeek}
                onUpdateSegmentText={handleUpdateSegmentText}
                onRenameSpeaker={handleRenameSpeaker}
                speakerColors={speakerColors}
              />

              {/* AI Summary and Tasks */}
              <SummaryView summary={diarizationResult.summary} />
            </div>
          </div>
        )}
      </main>

      {/* Settings Modal */}
      {showSettingsModal && (
        <SettingsModal 
          currentSettings={settings} 
          onSave={handleSaveSettings} 
          onClose={() => setShowSettingsModal(false)} 
        />
      )}
    </div>
  );
}

/* Local Settings Modal Component */
interface SettingsModalProps {
  currentSettings: ApiSettings;
  onSave: (provider: ApiProvider, apiKey: string, model: string, language: OutputLanguage) => void;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ currentSettings, onSave, onClose }) => {
  const [provider, setProvider] = useState<ApiProvider>(currentSettings.provider);
  const [apiKey, setApiKey] = useState(currentSettings.apiKey);
  const [model, setModel] = useState(currentSettings.model);
  const [language, setLanguage] = useState<OutputLanguage>(currentSettings.language || 'ko');

  // Automatically adjust default model based on selected provider
  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const prov = e.target.value as ApiProvider;
    setProvider(prov);
    if (prov === 'gemini') {
      setModel('gemini-2.5-flash');
    } else {
      setModel('google/gemini-2.5-flash');
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(provider, apiKey, model, language);
  };

  return (
    <div className="modal-overlay">
      <div className="card modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Settings size={20} />
            <span>API 서비스 연동 설정</span>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} style={{ marginTop: '1rem' }}>
          <div className="form-group">
            <label htmlFor="provider-select">API 서비스 제공업체</label>
            <select
              id="provider-select"
              className="form-control"
              value={provider}
              onChange={handleProviderChange}
            >
              <option value="gemini">Google Gemini API (Native)</option>
              <option value="openrouter">OpenRouter API</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="api-key-input">API Key</label>
            <input
              id="api-key-input"
              type="password"
              className="form-control"
              placeholder={provider === 'gemini' ? 'AI Studio Gemini API Key 입력' : 'OpenRouter API Key (sk-or-...) 입력'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="model-input">AI 모델 명</label>
            <input
              id="model-input"
              type="text"
              className="form-control"
              placeholder={provider === 'gemini' ? 'gemini-2.5-flash' : 'google/gemini-2.5-flash'}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="language-select">요약 출력 언어</label>
            <select
              id="language-select"
              className="form-control"
              value={language}
              onChange={(e) => setLanguage(e.target.value as OutputLanguage)}
            >
              <option value="ko">한국어 (Korean)</option>
              <option value="en">English (영어)</option>
              <option value="auto">회의 음성 언어에 맞춤 (Auto)</option>
            </select>
          </div>

          <div style={{ 
            fontSize: '0.8rem', 
            color: 'var(--color-text-muted)', 
            marginBottom: '1.5rem',
            padding: '0.75rem',
            background: 'rgba(255, 255, 255, 0.02)',
            borderRadius: '8px',
            lineHeight: 1.4
          }}>
            {provider === 'gemini' ? (
              <span>
                Google AI Studio에서 발급받은 무료 또는 유료 API 키를 사용합니다. 
                오디오 모달리티가 지원되는 <strong>gemini-2.5-flash</strong> 모델이 권장됩니다.
              </span>
            ) : (
              <span>
                OpenRouter API 키를 사용하여 대화 및 녹음을 처리합니다. 
                오디오 입력 기능이 호환되는 <strong>google/gemini-2.5-flash</strong> 등의 모델을 입력하세요.
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={onClose}
            >
              취소
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
            >
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
