import React, { useRef } from 'react';
import { Clock } from 'lucide-react';
import type { TranscriptSegment } from '../services/api';

interface SpeakerTimelineProps {
  transcript: TranscriptSegment[];
  totalDuration: number;
  currentTime: number;
  onSeek: (time: number) => void;
  speakerColors: { [key: string]: number };
}

export const SpeakerTimeline: React.FC<SpeakerTimelineProps> = ({
  transcript,
  totalDuration,
  currentTime,
  onSeek,
  speakerColors,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  if (!transcript || transcript.length === 0 || totalDuration === 0) {
    return null;
  }

  // Find unique speakers
  const speakers = Array.from(new Set(transcript.map(s => s.speaker)));

  // Format time for the ruler (e.g., 00:00)
  const formatTime = (secs: number): string => {
    const mins = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Generate ruler tick marks (e.g. 5 ticks across duration)
  const renderRuler = () => {
    const ticks = [];
    const numTicks = 6;
    for (let i = 0; i < numTicks; i++) {
      const timeVal = (totalDuration / (numTicks - 1)) * i;
      const leftPercent = (i / (numTicks - 1)) * 100;
      ticks.push(
        <div key={i} className="ruler-mark" style={{ left: `${leftPercent}%` }}>
          {formatTime(timeVal)}
        </div>
      );
    }
    return ticks;
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const clickedRatio = Math.max(0, Math.min(1, clickX / width));
    const seekTime = clickedRatio * totalDuration;
    onSeek(seekTime);
  };

  const playheadPercent = (currentTime / totalDuration) * 100;

  return (
    <div className="card">
      <div className="card-title">
        <Clock size={20} />
        <span>화자 대화 흐름 타임라인</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
        {/* Ruler */}
        <div className="timeline-ruler" style={{ position: 'relative', width: '100%', height: '25px' }}>
          {renderRuler()}
        </div>

        {/* Tracks Grid */}
        <div 
          ref={containerRef}
          onClick={handleTimelineClick}
          style={{ 
            position: 'relative', 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '0.75rem', 
            cursor: 'pointer',
            padding: '4px 0' 
          }}
        >
          {/* Vertical scrubber line */}
          <div 
            className="timeline-progress-bar" 
            style={{ 
              left: `${playheadPercent}%`,
              height: '100%' 
            }}
          />

          {/* Render one track per speaker */}
          {speakers.map((speaker) => {
            // Get all segments for this speaker
            const speakerSegments = transcript.filter(s => s.speaker === speaker);
            const colorIndex = speakerColors[speaker] !== undefined ? speakerColors[speaker] : 0;

            return (
              <div 
                key={speaker} 
                style={{ 
                  display: 'grid', 
                  gridTemplateColumns: '110px 1fr', 
                  alignItems: 'center', 
                  gap: '1rem' 
                }}
              >
                {/* Speaker Label */}
                <div 
                  style={{ 
                    fontSize: '0.85rem', 
                    fontWeight: 600, 
                    color: 'var(--color-text-sub)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                  title={speaker}
                >
                  {speaker}
                </div>

                {/* Track */}
                <div className="timeline-track" style={{ position: 'relative', width: '100%' }}>
                  {speakerSegments.map((segment) => {
                    const left = (segment.startTime / totalDuration) * 100;
                    const width = ((segment.endTime - segment.startTime) / totalDuration) * 100;

                    return (
                      <div
                        key={segment.id}
                        className={`timeline-block speaker-color-${colorIndex}`}
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                          minWidth: '4px',
                        }}
                        title={`${segment.speaker} (${formatTime(segment.startTime)} - ${formatTime(segment.endTime)})`}
                        onClick={(e) => {
                          e.stopPropagation(); // prevent seek to random click
                          onSeek(segment.startTime);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
