import React, { useState, useEffect } from 'react';
import { FileText, ClipboardList, CheckSquare } from 'lucide-react';
import type { MeetingSummary } from '../services/api';

interface SummaryViewProps {
  summary: MeetingSummary;
}

export const SummaryView: React.FC<SummaryViewProps> = ({ summary }) => {
  const [completedItems, setCompletedItems] = useState<{ [key: number]: boolean }>({});

  // Reset completion states when a new summary is loaded
  useEffect(() => {
    setCompletedItems({});
  }, [summary]);

  if (!summary) {
    return (
      <div className="card empty-state">
        <FileText size={40} className="empty-state-icon" />
        <span>회의 요약 데이터가 아직 생성되지 않았습니다.</span>
      </div>
    );
  }

  const toggleActionItem = (index: number) => {
    setCompletedItems(prev => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  return (
    <div className="card summary-card">
      <div className="card-title">
        <FileText size={20} />
        <span>AI 회의 주요 요약</span>
      </div>

      <div className="summary-container">
        {/* Title */}
        <h2 style={{ 
          fontFamily: 'var(--font-heading)', 
          fontSize: '1.4rem', 
          fontWeight: 700, 
          color: 'var(--color-text-main)',
          marginBottom: '0.5rem' 
        }}>
          {summary.title || '회의 요약'}
        </h2>

        {/* Overview */}
        {summary.overview && (
          <div className="summary-overview">
            {summary.overview}
          </div>
        )}

        {/* Key Points */}
        {summary.keyPoints && summary.keyPoints.length > 0 && (
          <div className="summary-section">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={16} />
              <span>주요 논의 사항</span>
            </h3>
            <ul className="summary-list">
              {summary.keyPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Items */}
        {summary.actionItems && summary.actionItems.length > 0 && (
          <div className="summary-section">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckSquare size={16} />
              <span>후속 조치 사항 (Action Items)</span>
            </h3>
            <div className="action-items-list">
              {summary.actionItems.map((item, idx) => {
                const isCompleted = !!completedItems[idx];
                return (
                  <div 
                    key={idx} 
                    className={`action-item-row ${isCompleted ? 'completed' : ''}`}
                    onClick={() => toggleActionItem(idx)}
                  >
                    <div style={{ color: isCompleted ? 'var(--color-success)' : 'var(--color-text-muted)', display: 'flex', alignItems: 'center', flexShrink: 0, marginTop: '2px' }}>
                      {isCompleted ? (
                        <CheckSquare size={18} fill="rgba(16, 185, 129, 0.2)" />
                      ) : (
                        <div style={{ width: '18px', height: '18px', border: '2px solid var(--border-color)', borderRadius: '4px' }} />
                      )}
                    </div>
                    <span className="action-item-text">{item}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
