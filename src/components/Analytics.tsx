import React from 'react';
import { BarChart3 } from 'lucide-react';
import type { TranscriptSegment } from '../services/api';

interface AnalyticsProps {
  transcript: TranscriptSegment[];
  speakerColors: { [key: string]: number };
}

export const Analytics: React.FC<AnalyticsProps> = ({ transcript, speakerColors }) => {
  if (!transcript || transcript.length === 0) {
    return null;
  }

  // Calculate talk time per speaker
  const speakerStats: { [key: string]: number } = {};
  let totalSpeakingTime = 0;

  transcript.forEach((segment) => {
    const duration = segment.endTime - segment.startTime;
    if (duration > 0) {
      speakerStats[segment.speaker] = (speakerStats[segment.speaker] || 0) + duration;
      totalSpeakingTime += duration;
    }
  });

  const speakers = Object.keys(speakerStats).sort(
    (a, b) => speakerStats[b] - speakerStats[a]
  );

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    if (mins > 0) {
      return `${mins}분 ${secs}초`;
    }
    return `${secs}초`;
  };

  return (
    <div className="card">
      <div className="card-title">
        <BarChart3 size={20} />
        <span>화자 발언 비율 분석</span>
      </div>

      <div className="analytics-container">
        {speakers.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
            분석할 발언 데이터가 없습니다.
          </p>
        ) : (
          speakers.map((speaker) => {
            const speakingTime = speakerStats[speaker];
            const percentage = totalSpeakingTime > 0 
              ? Math.round((speakingTime / totalSpeakingTime) * 100) 
              : 0;
            const colorIndex = speakerColors[speaker] !== undefined ? speakerColors[speaker] : 0;

            return (
              <div key={speaker} className="speaker-stat-row">
                <div className="speaker-stat-header">
                  <div className="speaker-stat-name">
                    <span 
                      className={`speaker-avatar-circle speaker-color-${colorIndex}`} 
                    />
                    <span>{speaker}</span>
                  </div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--color-text-main)', marginRight: '0.5rem' }}>
                      {percentage}%
                    </span>
                    <span>({formatDuration(speakingTime)})</span>
                  </div>
                </div>
                <div className="speaker-stat-bar-bg">
                  <div 
                    className={`speaker-stat-bar-fill speaker-color-${colorIndex}`} 
                    style={{ width: `${percentage}%` }}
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
