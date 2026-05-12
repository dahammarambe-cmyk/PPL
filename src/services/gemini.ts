import { GoogleGenAI, Type } from "@google/genai";
import mammoth from 'mammoth';
import { toast } from 'sonner';
import * as pdfjs from 'pdfjs-dist';

// Configure pdfjs worker
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function extractTextFromPDF(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(' ');
    fullText += pageText + '\n';
    
    // Safety break for extremely large text extraction to prevent browser crash
    if (fullText.length > 2 * 1024 * 1024) { // 2MB of pure text is a lot
      fullText += "\n[TEXT TRUNCATED DUE TO EXTREME LENGTH]";
      break; 
    }
  }
  return fullText;
}

export const generateQuizFromFiles = async (files: File[], quizTitle: string) => {
  const model = "gemini-3-flash-preview";
  
  // High-capacity text limit for large documents (approx 1M tokens safe limit)
  const MAX_TEXT_SIZE = 2.5 * 1024 * 1024; 
  let currentSize = 0;
  
  const parts: any[] = [{ text: `Generate a comprehensive and intense quiz titled "${quizTitle}" based on the following document content.` }];
  currentSize += parts[0].text.length;

  for (const file of files) {
    if (currentSize > MAX_TEXT_SIZE) break;

    try {
      let extractedText = '';
      if (file.type === 'application/pdf') {
        extractedText = await extractTextFromPDF(file);
      } else if (file.name.endsWith('.docx')) {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        extractedText = result.value;
      } else {
        extractedText = await file.text();
      }

      // If extracting from multiple files, we ensure we get a representative sample from each
      const textPart = `\n\n--- DOCUMENT: ${file.name} ---\n\n${extractedText}`;
      
      if (textPart.length + currentSize > MAX_TEXT_SIZE) {
        // Sample bits if it exceeds capacity
        const remaining = MAX_TEXT_SIZE - currentSize;
        if (remaining > 1000) {
          const half = Math.floor(remaining / 2);
          const sampledText = textPart.slice(0, half) + "\n... [CONTENT TRUNCATED FOR CAPACITY] ...\n" + textPart.slice(-half);
          parts.push({ text: sampledText });
        }
        currentSize = MAX_TEXT_SIZE;
        break;
      } else {
        parts.push({ text: textPart });
        currentSize += textPart.length;
      }
    } catch (e) {
      console.error(`Failed to process ${file.name}:`, e);
      toast.error(`Could not process ${file.name}. It might be too large or protected.`);
    }
  }

  const contents = [{ role: 'user', parts }];

  const systemInstruction = `
    You are an AI Quiz Architect. Your task is to AUTONOMOUSLY generate a high-quality educational quiz.
    
    Generation Protocol:
    1. CROSS-DOCUMENT SAMPLING: Extract diverse concepts, nuanced details, and critical definitions from ALL provided source materials. Ensure questions are distributed randomly and representatively across the entire dataset.
    2. QUESTION VOLUME: Generate exactly 50 multiple-choice questions (MCQs).
    3. COGNITIVE DEPTH: Create questions that test recall, conceptual synthesis, and technical understanding.
    4. ACCURACY: All options must be plausible, but only one is objectively correct based on source documents.
    
    Constraints:
    - Target Topic: ${quizTitle}
    - Quiz Structure: Exactly 50 MCQs.
    - Format: 4 options per question.
    - Rationale: Mandatory "explanation" field for each question.
    - Output: VALID JSON ONLY.
  `;

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: "Main topic of the quiz" },
          description: { type: Type.STRING, description: "A brief description of what the quiz covers" },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING, description: "The question text" },
                options: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING },
                  description: "List of 4 possible answers"
                },
                correctAnswerIndex: { type: Type.INTEGER, description: "0-based index of the correct answer" },
                explanation: { type: Type.STRING, description: "Why the answer is correct" }
              },
              required: ["text", "options", "correctAnswerIndex", "explanation"]
            }
          }
        },
        required: ["topic", "description", "questions"]
      }
    }
  });

  const rawText = response.text;
  if (!rawText) throw new Error("No response from AI");
  
  return JSON.parse(rawText);
};

export const regenerateSingleQuestion = async (files: File[], quizTitle: string, existingQuestions: string[]) => {
  const model = "gemini-3-flash-preview";
  const MAX_TEXT_SIZE = 2.5 * 1024 * 1024; 
  let currentSize = 0;
  
  const parts: any[] = [{ text: `Generate ONE new, unique multiple-choice question for the quiz "${quizTitle}" based on the following content. 
    IMPORTANT: This question MUST NOT be any of the following already existing questions: ${existingQuestions.join(' | ')}` }];
  currentSize += parts[0].text.length;

  for (const file of files) {
    if (currentSize > MAX_TEXT_SIZE) break;
    try {
      let extractedText = '';
      if (file.type === 'application/pdf') {
        extractedText = await extractTextFromPDF(file);
      } else if (file.name.endsWith('.docx')) {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        extractedText = result.value;
      } else {
        extractedText = await file.text();
      }

      const textPart = `\n\n--- DOCUMENT: ${file.name} ---\n\n${extractedText}`;
      if (textPart.length + currentSize > MAX_TEXT_SIZE) {
        const remaining = MAX_TEXT_SIZE - currentSize;
        if (remaining > 500) {
          parts.push({ text: textPart.slice(0, remaining) + "... [TRUNCATED]" });
        }
        break;
      } else {
        parts.push({ text: textPart });
        currentSize += textPart.length;
      }
    } catch (e) {
      console.error(e);
    }
  }

  const contents = [{ role: 'user', parts }];

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: "You are an AI Quiz Architect. Generate exactly one MCQ question in JSON format based on the source materials provided. Ensure it is unique and technical.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctAnswerIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING }
        },
        required: ["text", "options", "correctAnswerIndex", "explanation"]
      }
    }
  });

  const rawText = response.text;
  if (!rawText) throw new Error("No response from AI");
  return JSON.parse(rawText);
};

export const generateQuizReport = async (quizTitle: string, score: number, total: number, answers: any[]) => {
    const model = "gemini-3-flash-preview";
    
    const prompt = `
        A user has completed a quiz.
        Quiz Title: ${quizTitle}
        Score: ${score}/${total} (${((score/total)*100).toFixed(1)}%)
        Detailed Performance: ${JSON.stringify(answers)}
        
        Provide an encouraging but critical feedback report. 
        Highlight specific areas or concepts where the user struggled (based on the questions they got wrong).
        Suggest 2-3 specific study tips or topics to review.
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            systemInstruction: "You are a supportive academic coach providing feedback on quiz performance."
        }
    });

    return response.text;
};
