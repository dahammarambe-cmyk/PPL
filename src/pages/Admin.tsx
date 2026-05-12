import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { generateQuizFromFiles } from '../services/gemini';
import { useDropzone } from 'react-dropzone';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Loader2, Upload, FileText, CheckCircle2, AlertCircle, Save, Edit3, Trash2, RefreshCcw, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ScrollArea } from '@/components/ui/scroll-area';
import { motion, AnimatePresence } from 'motion/react';
import { Textarea } from '@/components/ui/textarea';
import { regenerateSingleQuestion } from '../services/gemini';
import { jsPDF } from 'jspdf';

export default function AdminPage() {
  const { user } = useAuth();
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'review' | 'saving' | 'success'>('idle');
  const [generatedQuiz, setGeneratedQuiz] = useState<any | null>(null);
  const [regeneratingIndex, setRegeneratingIndex] = useState<number | null>(null);

  const onDrop = (acceptedFiles: File[]) => {
    setFiles(prev => [...prev, ...acceptedFiles]);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/msword': ['.doc'],
      'text/plain': ['.txt']
    },
    onDropRejected: (rejections) => {
      console.error("Rejections:", rejections);
      toast.error("Unsupported file type or too large.");
    }
  });

  const handleGenerate = async () => {
    if (!title.trim()) return toast.error("Please enter a quiz title");
    if (files.length === 0) return toast.error("Please upload at least one file");

    const totalSize = files.reduce((acc, f) => acc + f.size, 0);
    if (totalSize > 2048 * 1024 * 1024) { // 2GB limit
      return toast.error("File volume exceeds 2GB safety limit.");
    }

    setLoading(true);
    setStatus('processing');
    try {
      console.log("Analyzing files:", files.map(f => f.name));
      const quizData = await generateQuizFromFiles(files, title);
      setGeneratedQuiz(quizData);
      setStatus('review');
      toast.success("AI Synthesis Complete: 50 Questions synthesized from dataset.");
    } catch (error) {
      console.error("Analysis Failure:", error);
      toast.error("Autonomous generation failed due to dataset complexity.");
      setStatus('idle');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateQuestion = async (index: number) => {
    if (!generatedQuiz || files.length === 0) return;
    
    setRegeneratingIndex(index);
    try {
      const existingQuestionTexts = generatedQuiz.questions.map((q: any) => q.text);
      const newQuestion = await regenerateSingleQuestion(files, title || generatedQuiz.topic, existingQuestionTexts);
      
      const newQuestions = [...generatedQuiz.questions];
      newQuestions[index] = newQuestion;
      setGeneratedQuiz({ ...generatedQuiz, questions: newQuestions });
      toast.success(`Question ${index + 1} regenerated successfully.`);
    } catch (error) {
      console.error("Regeneration error:", error);
      toast.error("Failed to regenerate question. Please try again.");
    } finally {
      setRegeneratingIndex(null);
    }
  };

  const handleDownloadJSON = () => {
    if (!generatedQuiz) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(generatedQuiz, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `${title || generatedQuiz.topic}_quiz.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    toast.success("JSON Download started");
  };

  const handleDownloadPDF = () => {
    if (!generatedQuiz) return;
    const doc = new jsPDF();
    const margin = 10;
    let y = 20;

    doc.setFontSize(22);
    doc.text(title || generatedQuiz.topic, margin, y);
    y += 10;
    doc.setFontSize(12);
    doc.text(generatedQuiz.description || '', margin, y, { maxWidth: 190 });
    y += 15;

    generatedQuiz.questions.forEach((q: any, i: number) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(14);
      doc.text(`${i + 1}. ${q.text}`, margin, y, { maxWidth: 190 });
      y += 10;
      doc.setFontSize(11);
      q.options.forEach((opt: string, oi: number) => {
        if (y > 280) {
          doc.addPage();
          y = 20;
        }
        const prefix = String.fromCharCode(65 + oi);
        doc.text(`${prefix}) ${opt}`, margin + 5, y, { maxWidth: 180 });
        y += 7;
      });
      y += 5;
    });

    doc.save(`${title || generatedQuiz.topic}_quiz.pdf`);
    toast.success("PDF Download started");
  };

  const handleFinalSave = async () => {
    if (!generatedQuiz) return;
    
    setLoading(true);
    setStatus('saving');
    try {
      // Create Quiz Metadata
      const quizRef = await addDoc(collection(db, 'quizzes'), {
        title: title || generatedQuiz.topic,
        description: generatedQuiz.description,
        topic: generatedQuiz.topic,
        createdBy: user?.uid,
        createdAt: new Date().toISOString(),
        totalQuestions: generatedQuiz.questions.length
      });

      // Add Questions
      const questionsCol = collection(db, 'quizzes', quizRef.id, 'questions');
      for (const q of generatedQuiz.questions) {
        await addDoc(questionsCol, {
          quizId: quizRef.id,
          ...q
        });
      }

      setStatus('success');
      toast.success("Quiz saved successfully!");
      setFiles([]);
      setTitle('');
      setGeneratedQuiz(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'quizzes');
      setStatus('review');
    } finally {
      setLoading(false);
    }
  };

  const updateQuestion = (index: number, field: string, value: any) => {
    if (!generatedQuiz) return;
    const newQuestions = [...generatedQuiz.questions];
    newQuestions[index] = { ...newQuestions[index], [field]: value };
    setGeneratedQuiz({ ...generatedQuiz, questions: newQuestions });
  };

  const updateOption = (qIdx: number, oIdx: number, value: string) => {
    if (!generatedQuiz) return;
    const newQuestions = [...generatedQuiz.questions];
    const newOptions = [...newQuestions[qIdx].options];
    newOptions[oIdx] = value;
    newQuestions[qIdx] = { ...newQuestions[qIdx], options: newOptions };
    setGeneratedQuiz({ ...generatedQuiz, questions: newQuestions });
  };

  const removeQuestion = (index: number) => {
    if (!generatedQuiz) return;
    const newQuestions = generatedQuiz.questions.filter((_: any, i: number) => i !== index);
    setGeneratedQuiz({ ...generatedQuiz, questions: newQuestions });
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  return (
    <div className="flex-1 grid grid-cols-12 gap-0 min-h-[calc(100vh-6rem)] bg-[#0D0D0D]">
      {/* Left Panel: Upload (5 cols) */}
      <section className="col-span-12 md:col-span-5 border-r border-zinc-800 flex flex-col p-12 bg-black">
        <div className="mb-12">
          <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-emerald-500">Phase 01 / Deep Ingestion</span>
          <h2 className="text-6xl font-black mt-4 leading-tight uppercase tracking-tighter text-white">QUIZ<br/>ARCHITECT</h2>
          <p className="text-xs font-bold text-zinc-500 mt-4 uppercase tracking-widest leading-relaxed max-w-sm">Autonomous cross-document analysis for datasets up to 2GB. 50-Question synthesis engine.</p>
        </div>

        <div className="flex-1 flex flex-col gap-12">
          <div className="space-y-4">
            <label className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400 block px-1">Quiz Identifier</label>
            <Input 
              className="bg-zinc-900 border-zinc-800 rounded-none h-16 text-xl font-black uppercase tracking-normal focus:ring-2 focus:ring-emerald-500 transition-all text-white placeholder:text-zinc-600 !opacity-100 placeholder:opacity-50"
              placeholder="E.G. GLOBAL MACROECONOMICS 500" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div 
            {...getRootProps()} 
            className={`flex-1 border-2 border-dashed rounded-[2rem] flex flex-col items-center justify-center p-12 transition-all cursor-pointer
              ${isDragActive ? 'border-emerald-500 bg-emerald-500/5' : 'border-zinc-800 hover:border-emerald-500/30 bg-zinc-900/20'}
            `}
          >
            <input {...getInputProps()} />
            <Upload className="h-16 w-16 text-zinc-700 mb-6" />
            <p className="text-xl font-black uppercase tracking-tighter mb-2">Drop Dataset Here</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">PDF / DOCX / TXT (MAX 2GB)</p>
            <Button className="mt-8 bg-white text-black font-black uppercase tracking-widest rounded-none px-8">Browse Files</Button>
          </div>

          <Button 
            className="w-full h-20 text-2xl font-black uppercase tracking-tighter rounded-none bg-emerald-500 hover:bg-emerald-400 text-black shadow-2xl shadow-emerald-500/20" 
            onClick={handleGenerate} 
            disabled={loading || files.length === 0}
          >
            {loading ? (
              <>
                <Loader2 className="mr-3 h-6 w-6 animate-spin" />
                {status === 'processing' ? 'Processing Docs...' : 'Saving...'}
              </>
            ) : (
              'Generate Quiz'
            )}
          </Button>
        </div>
      </section>

      {/* Right Panel: File List or Review Questions */}
      <section className="col-span-12 md:col-span-7 p-12 flex flex-col bg-[#0D0D0D]">
        {status === 'review' && generatedQuiz ? (
          <>
            <div className="mb-12 flex justify-between items-end">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">02 / Review Sync</span>
                <h2 className="text-5xl font-black mt-2 leading-none uppercase tracking-tighter">EDIT<br/>QUESTIONS</h2>
              </div>
              <div className="flex gap-4">
                <Button 
                  variant="outline"
                  className="h-16 px-6 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-white rounded-none uppercase tracking-widest text-[10px] font-bold"
                  onClick={handleDownloadJSON}
                >
                  <Download className="mr-2 h-4 w-4" /> JSON
                </Button>
                <Button 
                  variant="outline"
                  className="h-16 px-6 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-white rounded-none uppercase tracking-widest text-[10px] font-bold"
                  onClick={handleDownloadPDF}
                >
                  <Download className="mr-2 h-4 w-4" /> PDF
                </Button>
                <Button 
                  className="h-16 px-10 text-xl font-black bg-emerald-500 hover:bg-emerald-400 text-black rounded-none uppercase tracking-tighter"
                  onClick={handleFinalSave}
                  disabled={loading}
                >
                  {loading ? <Loader2 className="animate-spin" /> : 'Finalize Quiz'}
                </Button>
              </div>
            </div>

            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-12">
                {generatedQuiz.questions.map((q: any, qIdx: number) => (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={qIdx} 
                    className="border-2 border-zinc-800 bg-zinc-900/10 p-8 space-y-6 group"
                  >
                    <div className="flex justify-between items-start">
                      <span className="text-6xl font-black text-zinc-800 leading-none">0{qIdx + 1}</span>
                      <div className="flex gap-2">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="text-zinc-700 hover:text-emerald-500 hover:bg-zinc-800" 
                          onClick={() => handleRegenerateQuestion(qIdx)}
                          disabled={regeneratingIndex === qIdx}
                        >
                          <RefreshCcw className={`h-5 w-5 ${regeneratingIndex === qIdx ? 'animate-spin' : ''}`} />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-zinc-700 hover:text-red-500 hover:bg-zinc-800" onClick={() => removeQuestion(qIdx)}>
                          <Trash2 className="h-5 w-5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">Question Text</label>
                      <Textarea 
                        value={q.text} 
                        onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
                        className="bg-zinc-950 border-zinc-800 rounded-none text-lg font-black uppercase tracking-tight focus:border-emerald-500 min-h-[100px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {q.options.map((opt: string, oIdx: number) => (
                        <div key={oIdx} className="space-y-1">
                          <div className="flex justify-between items-center px-1">
                            <label className="text-[9px] font-bold uppercase tracking-widest text-zinc-700">Option {oIdx + 1}</label>
                            <button 
                              onClick={() => updateQuestion(qIdx, 'correctAnswerIndex', oIdx)}
                              className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 border ${q.correctAnswerIndex === oIdx ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-800 text-zinc-600 hover:text-zinc-400'}`}
                            >
                              CORRECT
                            </button>
                          </div>
                          <Input 
                            value={opt} 
                            onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                            className="bg-zinc-950 border-zinc-800 rounded-none h-12 text-sm font-bold uppercase tracking-tight focus:border-emerald-500"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">Rationale / Explanation</label>
                      <Textarea 
                        value={q.explanation} 
                        onChange={(e) => updateQuestion(qIdx, 'explanation', e.target.value)}
                        className="bg-zinc-950 border-zinc-800 rounded-none text-xs font-bold uppercase tracking-widest focus:border-emerald-500 min-h-[80px] text-zinc-400"
                      />
                    </div>
                  </motion.div>
                ))}
              </div>
            </ScrollArea>
          </>
        ) : (
          <>
            <div className="mb-12">
              <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">02 / Source Control</span>
              <h2 className="text-5xl font-black mt-2 leading-none uppercase tracking-tighter">DATA<br/>SOURCES</h2>
            </div>

            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-4">
                {files.length === 0 ? (
                  <div className="h-[400px] flex flex-col items-center justify-center border border-zinc-800 bg-zinc-900/10 gap-4">
                    <FileText className="h-10 w-10 text-zinc-800" />
                    <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-700">No files staged for injestion</p>
                  </div>
                ) : (
                  files.map((file, i) => (
                    <div key={i} className="flex items-center justify-between p-6 bg-zinc-900 border border-zinc-800 group hover:border-emerald-500/50 transition-colors">
                      <div className="flex items-center gap-6">
                        <div className="bg-zinc-800 p-3 rounded-xl"><FileText className="h-6 w-6 text-emerald-500" /></div>
                        <div className="space-y-0.5">
                          <p className="text-lg font-black uppercase tracking-tighter transition-colors group-hover:text-emerald-500">{file.name}</p>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                        </div>
                      </div>
                      <Button variant="ghost" className="text-zinc-500 hover:text-red-500 hover:bg-zinc-800 font-bold uppercase tracking-widest text-[10px]" onClick={() => removeFile(i)}>Detach</Button>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </>
        )}

        {status === 'success' && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 p-10 border-2 border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between"
          >
            <div className="space-y-1">
              <h4 className="text-2xl font-black uppercase tracking-tighter text-emerald-500 leading-none">System Sync Complete</h4>
              <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">The Quiz Engine has internalized the provided data.</p>
            </div>
            <Button className="bg-emerald-500 text-black font-black uppercase tracking-widest rounded-none" onClick={() => setStatus('idle')}>
              Acknowledge
            </Button>
          </motion.div>
        )}
      </section>
    </div>
  );
}
