import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Play, Pause, Upload, AlertCircle } from 'lucide-react';

interface AudioRecorderProps {
  onAudioReady: (blob: Blob, base64: string, mimeType: string) => void;
  isProcessing: boolean;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({ onAudioReady, isProcessing }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [timer, setTimer] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  
  // Web Audio API refs for visualization
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Clean up timers and audio contexts on unmount
  useEffect(() => {
    return () => {
      stopTimer();
      stopVisualization();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startTimer = () => {
    setTimer(0);
    timerIntervalRef.current = window.setInterval(() => {
      setTimer(prev => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Web Audio Visualizer Setup
  const setupVisualization = (stream: MediaStream) => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;
      dataArrayRef.current = dataArray;
      sourceRef.current = source;

      drawWaveform();
    } catch (e) {
      console.error('시각화 컨텍스트 생성 실패:', e);
    }
  };

  const drawWaveform = () => {
    if (!canvasRef.current || !analyserRef.current || !dataArrayRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const dataArray = dataArrayRef.current;
    const bufferLength = analyser.frequencyBinCount;

    const draw = () => {
      if (!isRecording || isPaused) return;

      animationFrameRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray as any);

      ctx.fillStyle = '#0f172a'; // match waveform background
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;

        // Custom gradient for visual wow factor (Indigo to Purple)
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, '#6366f1');
        gradient.addColorStop(0.5, '#a855f7');
        gradient.addColorStop(1, '#ec4899');
        ctx.fillStyle = gradient;

        ctx.fillRect(x, canvas.height - barHeight, barWidth - 2, barHeight);
        x += barWidth;
      }
    };

    draw();
  };

  const stopVisualization = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }
    audioContextRef.current = null;
    analyserRef.current = null;
    dataArrayRef.current = null;
    sourceRef.current = null;
  };

  // Start recording
  const handleStartRecording = async () => {
    setErrorMsg(null);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64data = (reader.result as string).split(',')[1];
          onAudioReady(audioBlob, base64data, mediaRecorder.mimeType);
        };
        
        // Stop stream tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(1000); // chunk every second
      setIsRecording(true);
      setIsPaused(false);
      startTimer();
      setupVisualization(stream);
    } catch (e: any) {
      console.error('마이크 액세스 오류:', e);
      setErrorMsg('마이크 권한을 획득할 수 없습니다. 브라우저 설정에서 마이크 액세스를 허용해주세요.');
    }
  };

  // Pause recording
  const handlePauseRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      if (isPaused) {
        mediaRecorderRef.current.resume();
        setIsPaused(false);
        // Resume visualizer
        timerIntervalRef.current = window.setInterval(() => {
          setTimer(prev => prev + 1);
        }, 1000);
        if (streamRef.current) {
          setupVisualization(streamRef.current);
        }
      } else {
        mediaRecorderRef.current.pause();
        setIsPaused(true);
        stopTimer();
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      }
    }
  };

  // Stop recording
  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      stopTimer();
      stopVisualization();
    }
  };

  // File Upload Logic
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processUploadedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processUploadedFile(e.target.files[0]);
    }
  };

  const processUploadedFile = (file: File) => {
    setErrorMsg(null);
    if (!file.type.startsWith('audio/')) {
      setErrorMsg('올바른 오디오 파일 형식을 업로드해 주세요 (mp3, wav, m4a, webm 등).');
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onloadend = () => {
      const base64data = (reader.result as string).split(',')[1];
      onAudioReady(file, base64data, file.type);
    };
  };

  return (
    <div className="card recorder-card">
      <div className="card-title">
        <Mic size={20} />
        <span>회의 녹음 및 파일 등록</span>
      </div>

      {errorMsg && (
        <div style={{
          display: 'flex', 
          alignItems: 'center', 
          gap: '0.5rem', 
          padding: '0.75rem', 
          background: 'rgba(239, 68, 68, 0.15)', 
          border: '1px solid rgba(239, 68, 68, 0.3)', 
          borderRadius: '8px', 
          color: '#fca5a5', 
          fontSize: '0.85rem',
          marginBottom: '1rem',
          textAlign: 'left',
          width: '100%'
        }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Timer & Visualization during recording */}
      {isRecording ? (
        <div style={{ width: '100%' }}>
          <div className="timer-display">{formatTime(timer)}</div>
          
          <canvas 
            ref={canvasRef} 
            className="waveform-canvas" 
            width={380} 
            height={90}
          />

          <div className="recorder-controls">
            <button 
              className={`btn btn-secondary ${isPaused ? 'btn-primary' : ''}`}
              onClick={handlePauseRecording}
              disabled={isProcessing}
              title={isPaused ? '녹음 재개' : '녹음 일시정지'}
            >
              {isPaused ? <Play size={18} /> : <Pause size={18} />}
              <span>{isPaused ? '재개' : '일시정지'}</span>
            </button>
            
            <button 
              className="btn btn-danger"
              onClick={handleStopRecording}
              disabled={isProcessing}
              title="녹음 중지"
            >
              <Square size={18} />
              <span>정지 & 분석</span>
            </button>
          </div>
        </div>
      ) : (
        /* Upload & Record Start UI */
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
              회의를 시작할 때 녹음 버튼을 누르거나, 휴대폰 등으로 이미 녹음된 오디오 파일을 드래그하여 업로드하세요.
            </p>
            <button 
              className="btn-record"
              onClick={handleStartRecording}
              disabled={isProcessing}
              title="회의 녹음 시작"
              style={{ margin: '0 auto 1rem auto' }}
            >
              <Mic size={28} />
            </button>
            <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>녹음 시작</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
            <span style={{ height: '1px', flexGrow: 1, background: 'var(--border-color)' }}></span>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>또는</span>
            <span style={{ height: '1px', flexGrow: 1, background: 'var(--border-color)' }}></span>
          </div>

          <label 
            className={`file-upload-zone ${dragActive ? 'active' : ''}`}
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            style={{ pointerEvents: isProcessing ? 'none' : 'auto', opacity: isProcessing ? 0.6 : 1 }}
          >
            <input 
              type="file" 
              style={{ display: 'none' }} 
              accept="audio/*" 
              onChange={handleFileChange}
              disabled={isProcessing}
            />
            <Upload size={32} className="file-upload-icon" />
            <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>회의 녹음 파일 선택</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              오디오 파일(WAV, MP3, M4A, WebM) 드래그 앤 드롭
            </div>
          </label>
        </div>
      )}
    </div>
  );
};
