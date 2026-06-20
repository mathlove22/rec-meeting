import React, { useState, useEffect, useRef } from 'react';
import { Search, Play } from 'lucide-react';
import type { TranscriptSegment } from '../services/api';

interface TranscriptViewProps {
  transcript: TranscriptSegment[];
  currentTime: number;
  onSegmentClick: (time: number) => void;
  onUpdateSegmentText: (id: string, text: string) => void;
  onRenameSpeaker: (oldName: string, newName: string) => void;
  speakerColors: { [key: string]: number };
}

export const TranscriptView: React.FC<TranscriptViewProps> = ({
  transcript,
  currentTime,
  onSegmentClick,
  onUpdateSegmentText,
  onRenameSpeaker,
  speakerColors,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const activeSegmentRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [renamingSpeaker, setRenamingSpeaker] = useState<{ [key: string]: string }>({});

  // Format time (seconds -> mm:ss)
  const formatTime = (secs: number): string => {
    const mins = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Find active segment matching playback time
  useEffect(() => {
    const active = transcript.find(
      (seg) => currentTime >= seg.startTime && currentTime <= seg.endTime
    );
    if (active) {
      setActiveSegmentId(active.id);
    }
  }, [currentTime, transcript]);

  // Autoscroll to active segment
  useEffect(() => {
    if (activeSegmentId && activeSegmentRef.current && listContainerRef.current) {
      const container = listContainerRef.current;
      const element = activeSegmentRef.current;

      const containerTop = container.scrollTop;
      const containerBottom = containerTop + container.clientHeight;
      const elementTop = element.offsetTop - container.offsetTop;
      const elementBottom = elementTop + element.clientHeight;

      // Scroll if element is out of view
      if (elementTop < containerTop || elementBottom > containerBottom) {
        container.scrollTo({
          top: elementTop - container.clientHeight / 2 + element.clientHeight / 2,
          behavior: 'smooth',
        });
      }
    }
  }, [activeSegmentId]);

  // Handle speaker rename focus/blur
  const handleSpeakerFocus = (speaker: string) => {
    if (renamingSpeaker[speaker] === undefined) {
      setRenamingSpeaker(prev => ({ ...prev, [speaker]: speaker }));
    }
  };

  const handleSpeakerChange = (speaker: string, value: string) => {
    setRenamingSpeaker(prev => ({ ...prev, [speaker]: value }));
  };

  const handleSpeakerBlur = (oldName: string) => {
    const newName = renamingSpeaker[oldName]?.trim();
    if (newName && newName !== oldName) {
      onRenameSpeaker(oldName, newName);
      // Clean up local rename state
      const updated = { ...renamingSpeaker };
      delete updated[oldName];
      setRenamingSpeaker(updated);
    }
  };

  const handleSpeakerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  // Filter transcript segments
  const filteredTranscript = transcript.filter((seg) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      seg.text.toLowerCase().includes(searchLower) ||
      seg.speaker.toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="card" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="transcript-header">
        <div className="card-title" style={{ margin: 0 }}>
          <span>회의 전체 스크립트</span>
        </div>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search 
            size={16} 
            style={{ 
              position: 'absolute', 
              left: '10px', 
              color: 'var(--color-text-muted)',
              pointerEvents: 'none'
            }} 
          />
          <input
            type="text"
            className="form-control transcript-search"
            style={{ paddingLeft: '2rem', height: '36px', fontSize: '0.85rem' }}
            placeholder="화자 또는 내용 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div 
        ref={listContainerRef} 
        className="transcript-list" 
        style={{ flexGrow: 1, position: 'relative' }}
      >
        {filteredTranscript.length === 0 ? (
          <div className="empty-state">
            <span style={{ fontSize: '0.9rem' }}>검색 결과가 없거나 회의 분석 데이터가 존재하지 않습니다.</span>
          </div>
        ) : (
          filteredTranscript.map((segment) => {
            const isActive = segment.id === activeSegmentId;
            const colorIndex = speakerColors[segment.speaker] !== undefined ? speakerColors[segment.speaker] : 0;
            const initials = segment.speaker.replace(/[^A-Za-z0-9가-힣]/g, '').substring(0, 2) || 'S';

            return (
              <div
                key={segment.id}
                ref={isActive ? activeSegmentRef : null}
                className={`transcript-item ${isActive ? 'active' : ''}`}
              >
                {/* Speaker Avatar */}
                <div 
                  className={`speaker-avatar speaker-color-${colorIndex}`}
                  title={segment.speaker}
                >
                  {initials}
                </div>

                {/* Content */}
                <div className="transcript-item-content">
                  <div className="transcript-item-header">
                    <input
                      type="text"
                      className="speaker-name-input"
                      value={renamingSpeaker[segment.speaker] !== undefined ? renamingSpeaker[segment.speaker] : segment.speaker}
                      onFocus={() => handleSpeakerFocus(segment.speaker)}
                      onChange={(e) => handleSpeakerChange(segment.speaker, e.target.value)}
                      onBlur={() => handleSpeakerBlur(segment.speaker)}
                      onKeyDown={handleSpeakerKeyDown}
                      title="클릭하여 화자 이름 변경"
                    />
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span 
                        className="segment-time"
                        onClick={() => onSegmentClick(segment.startTime)}
                        title="이 위치부터 재생"
                      >
                        {formatTime(segment.startTime)}
                      </span>
                      <button 
                        className="play-segment-btn" 
                        onClick={() => onSegmentClick(segment.startTime)}
                        title="이 위치부터 재생"
                      >
                        <Play size={14} fill="currentColor" />
                      </button>
                    </div>
                  </div>

                  {/* Text Edit Area */}
                  <textarea
                    rows={1}
                    className="segment-text-edit"
                    value={segment.text}
                    onChange={(e) => onUpdateSegmentText(segment.id, e.target.value)}
                    onInput={(e) => {
                      // Auto-resize textarea height
                      const target = e.target as HTMLTextAreaElement;
                      target.style.height = 'auto';
                      target.style.height = `${target.scrollHeight}px`;
                    }}
                    ref={(el) => {
                      if (el) {
                        // Init height on render
                        el.style.height = 'auto';
                        el.style.height = `${el.scrollHeight}px`;
                      }
                    }}
                    title="클릭하여 내용 수정"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
