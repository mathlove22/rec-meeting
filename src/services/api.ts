export interface TranscriptSegment {
  id: string;
  speaker: string;
  startTime: number; // in seconds
  endTime: number; // in seconds
  text: string;
}

export interface MeetingSummary {
  title: string;
  overview: string;
  keyPoints: string[];
  actionItems: string[];
}

export interface DiarizationResult {
  speakers: string[];
  transcript: TranscriptSegment[];
  summary: MeetingSummary;
}

export type ApiProvider = 'gemini' | 'openrouter';
export type OutputLanguage = 'ko' | 'en' | 'auto';

export interface ApiSettings {
  provider: ApiProvider;
  apiKey: string;
  model: string;
  language: OutputLanguage;
}

// Convert MIME type to format extension required by OpenRouter
function getAudioFormatFromMime(mimeType: string): string {
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('webm')) return 'webm';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('aac')) return 'aac';
  if (mimeType.includes('m4a')) return 'm4a';
  return 'wav'; // default fallback
}

export async function processAudio(
  base64Audio: string,
  mimeType: string,
  settings: ApiSettings
): Promise<DiarizationResult> {
  const { provider, apiKey, model, language } = settings;

  if (!apiKey) {
    throw new Error('API Key가 입력되지 않았습니다. 설정에서 API Key를 입력해주세요.');
  }

  let languageInstruction = '';
  if (language === 'ko') {
    languageInstruction = `
IMPORTANT LANGUAGE REQUIREMENT:
- Write the transcript 'text' in the original language spoken in the audio.
- Write the entire 'summary' object (including 'title', 'overview', 'keyPoints', and 'actionItems') in Korean (한국어) regardless of the language spoken in the audio.
`;
  } else if (language === 'en') {
    languageInstruction = `
IMPORTANT LANGUAGE REQUIREMENT:
- Write the transcript 'text' in the original language spoken in the audio.
- Write the entire 'summary' object (including 'title', 'overview', 'keyPoints', and 'actionItems') in English regardless of the language spoken in the audio.
`;
  } else {
    languageInstruction = `
IMPORTANT LANGUAGE REQUIREMENT:
- Write the transcript 'text' and the 'summary' object in the dominant language spoken in the audio.
`;
  }

  const promptText = `You are an expert assistant specialized in audio transcription, speaker diarization, and meeting summarization.
Analyze the provided audio file. Perform accurate speaker diarization (separating different speakers) and transcribe their words.

Identify the speakers by voice pitch, tone, style, and flow. Use consistent labels for each speaker throughout the transcript (e.g., "Speaker 1", "Speaker 2", etc.). Do not try to guess their actual names, just use "Speaker 1", "Speaker 2" format.

Also, provide a detailed summary of the meeting, including a fitting title, a general overview, key points, and action items.

You must respond ONLY with a valid JSON object matching the following structure. Do not wrap the JSON in markdown formatting (like \`\`\`json). Just return the raw JSON string.

Expected JSON Structure:
{
  "speakers": ["Speaker 1", "Speaker 2"],
  "transcript": [
    {
      "speaker": "Speaker 1",
      "startTime": 0.0, // Start time of this segment in seconds (number, not string)
      "endTime": 4.5, // End time of this segment in seconds (number, not string)
      "text": "Hello and welcome to the project kick-off meeting."
    },
    {
      "speaker": "Speaker 2",
      "startTime": 5.0,
      "endTime": 9.2,
      "text": "Thank you. I'm excited to get started on this new sprint."
    }
  ],
  "summary": {
    "title": "Project Sprint Kick-off Meeting",
    "overview": "The team discussed the kickoff of the new sprint, including objectives and individual task assignments.",
    "keyPoints": [
      "Sprint objectives were outlined.",
      "Timeline and key milestones were confirmed."
    ],
    "actionItems": [
      "Review the backlog items (Speaker 1)",
      "Set up the repository (Speaker 2)"
    ]
  }
}

Ensure that "startTime" and "endTime" are numbers representing seconds. Make the segment sizes natural (typically 3 to 10 seconds per segment, or split when speakers change). Keep transcription text faithful to what is spoken.

${languageInstruction}`;

  try {
    if (provider === 'gemini') {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model || 'gemini-2.5-flash'}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: promptText },
                  {
                    inlineData: {
                      mimeType: mimeType,
                      data: base64Audio,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `Google API 오류: 상태 코드 ${response.status}`);
      }

      const resData = await response.json();
      const textResult = resData.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!textResult) {
        throw new Error('응답 결과를 파싱하는 데 실패했습니다. 응답 텍스트가 비어 있습니다.');
      }

      return parseJsonResult(textResult);

    } else {
      // OpenRouter provider
      const audioFormat = getAudioFormatFromMime(mimeType);
      
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': window.location.origin,
          'X-Title': 'VoxSplit Meeting Diarizer',
        },
        body: JSON.stringify({
          model: model || 'google/gemini-2.5-flash',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: promptText,
                },
                {
                  type: 'input_audio',
                  input_audio: {
                    data: base64Audio,
                    format: audioFormat,
                  },
                },
              ],
            },
          ],
          response_format: {
            type: 'json_object',
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `OpenRouter API 오류: 상태 코드 ${response.status}`);
      }

      const resData = await response.json();
      const textResult = resData.choices?.[0]?.message?.content;
      if (!textResult) {
        throw new Error('응답 결과를 파싱하는 데 실패했습니다. 응답 텍스트가 비어 있습니다.');
      }

      return parseJsonResult(textResult);
    }
  } catch (error) {
    console.error('API 호출 중 오류 발생:', error);
    throw error;
  }
}

function parseJsonResult(rawText: string): DiarizationResult {
  // Clean markdown backticks if returned (sometimes models ignore the direct raw request)
  let cleanText = rawText.trim();
  if (cleanText.startsWith('```')) {
    cleanText = cleanText.replace(/^```json\s*/i, '').replace(/```$/, '');
  }

  try {
    const data = JSON.parse(cleanText);
    
    // Validate structural requirements
    const speakers = Array.isArray(data.speakers) ? data.speakers : [];
    const rawTranscript = Array.isArray(data.transcript) ? data.transcript : [];
    
    // Map with unique client-side IDs
    const transcript: TranscriptSegment[] = rawTranscript.map((segment: any, idx: number) => ({
      id: `seg-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
      speaker: typeof segment.speaker === 'string' ? segment.speaker : 'Unknown Speaker',
      startTime: typeof segment.startTime === 'number' ? segment.startTime : 0,
      endTime: typeof segment.endTime === 'number' ? segment.endTime : 0,
      text: typeof segment.text === 'string' ? segment.text : '',
    }));

    const summary: MeetingSummary = {
      title: data.summary?.title || '회의 요약',
      overview: data.summary?.overview || '회의 전반에 대한 설명이 여기에 표시됩니다.',
      keyPoints: Array.isArray(data.summary?.keyPoints) ? data.summary.keyPoints : [],
      actionItems: Array.isArray(data.summary?.actionItems) ? data.summary.actionItems : [],
    };

    return {
      speakers,
      transcript,
      summary,
    };
  } catch (e) {
    console.error('JSON 파싱 에러. 원본 텍스트:', cleanText);
    throw new Error('AI 모델의 응답 형식이 올바르지 않은 JSON 데이터입니다. 다시 시도해 주세요.');
  }
}
