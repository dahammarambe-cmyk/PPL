import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { QuizAttempt, Question } from '../types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, ArrowLeft, Trophy, AlertTriangle, CheckCircle2, XCircle, Lightbulb, TrendingUp, Download } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import { toast } from 'sonner';

export default function ReportPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!attemptId) return;
      try {
        const attemptSnap = await getDoc(doc(db, 'attempts', attemptId));
        if (!attemptSnap.exists()) {
          return navigate('/dashboard');
        }
        const attemptData = { id: attemptSnap.id, ...attemptSnap.data() } as QuizAttempt;
        setAttempt(attemptData);

        // Fetch questions to show detailed breakdown
        const qSnap = await getDocs(collection(db, 'quizzes', attemptData.quizId, 'questions'));
        const qList = qSnap.docs.map(d => ({ id: d.id, ...d.data() } as Question));
        setQuestions(qList);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `attempts/${attemptId}`);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [attemptId]);

  if (loading) return <div className="h-screen flex items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (!attempt) return <div>Not found</div>;

  const scorePercentage = (attempt.score / attempt.totalQuestions) * 100;
  const isPassing = scorePercentage >= 70;

  const handleDownloadReport = () => {
    if (!attempt) return;
    const doc = new jsPDF();
    const margin = 10;
    let y = 20;

    doc.setFontSize(22);
    doc.text("Quiz Performance Report", margin, y);
    y += 10;
    
    doc.setFontSize(14);
    doc.text(`Score: ${attempt.score} / ${attempt.totalQuestions} (${Math.round(scorePercentage)}%)`, margin, y);
    y += 10;
    doc.text(`Date: ${new Date(attempt.completedAt).toLocaleDateString()}`, margin, y);
    y += 15;

    doc.setFontSize(16);
    doc.text("Questions Breakdown:", margin, y);
    y += 10;

    questions.forEach((q, i) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      const userAnswer = attempt.answers.find(a => a.questionId === q.id);
      const isCorrect = userAnswer?.isCorrect;
      
      doc.setFontSize(11);
      doc.setTextColor(isCorrect ? 0 : 200, isCorrect ? 100 : 0, 0); // Green if correct, Red/Grey if wrong
      doc.text(`${i + 1}. ${isCorrect ? '[CORRECT]' : '[INCORRECT]'} ${q.text}`, margin, y, { maxWidth: 190 });
      doc.setTextColor(0, 0, 0); // Reset
      y += 10;

      q.options.forEach((opt, oi) => {
        if (y > 280) {
          doc.addPage();
          y = 20;
        }
        const isSelected = userAnswer?.selectedOptionIndex === oi;
        const isCorrectOpt = oi === q.correctAnswerIndex;
        let prefix = "";
        if (isSelected) prefix += "[X] ";
        if (isCorrectOpt) prefix += "<- ";
        
        doc.text(`   ${prefix}${opt}`, margin + 5, y, { maxWidth: 180 });
        y += 7;
      });
      y += 5;
    });

    doc.save(`Quiz_Report_${attemptId}.pdf`);
    toast.success("Detailed report downloaded");
  };

  return (
    <div className="container mx-auto py-12 px-8 max-w-7xl space-y-12 pb-20">
      <div className="flex items-center gap-6">
        <Button variant="ghost" onClick={() => navigate('/dashboard')} className="text-zinc-500 hover:text-emerald-500 font-bold uppercase tracking-widest text-xs gap-2">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      </div>

      <div className="flex flex-col md:flex-row gap-12">
        {/* Left Stats Section */}
        <div className="w-full md:w-[400px] space-y-12">
          <div className="space-y-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-zinc-500">03 / Analysis</span>
            <h2 className="text-5xl font-black uppercase tracking-tighter leading-none">SESSION<br/>RESULTS</h2>
          </div>

          <div className="grid grid-cols-1 gap-6">
            <div className="bg-zinc-900 p-10 border border-zinc-800 relative group overflow-hidden">
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500 mb-2 block">Final Score</span>
              <div className="text-8xl font-black tracking-tighter leading-none">
                {Math.round(scorePercentage)}<span className="text-3xl align-top">%</span>
              </div>
              <div className="absolute -right-8 -bottom-8 text-[150px] font-black text-zinc-800/10 pointer-events-none group-hover:scale-110 transition-transform">
                {isPassing ? 'A+' : 'B'}
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex-1 p-6 bg-zinc-900 border border-zinc-800">
                <p className="text-2xl font-black text-emerald-500">{attempt.score}</p>
                <p className="text-[9px] font-bold uppercase text-zinc-500 tracking-widest">CORRECT</p>
              </div>
              <div className="flex-1 p-6 bg-zinc-900 border border-zinc-800">
                <p className="text-2xl font-black text-rose-500">{attempt.totalQuestions - attempt.score}</p>
                <p className="text-[9px] font-bold uppercase text-zinc-500 tracking-widest">ERRORS</p>
              </div>
            </div>

            <Button 
              className="w-full h-20 text-xl font-black uppercase tracking-tighter bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg shadow-emerald-500/10" 
              onClick={() => navigate(`/quiz/${attempt.quizId}`)}
            >
              Retake Module
            </Button>

            <Button 
              variant="outline"
              className="w-full h-14 text-xs font-bold uppercase tracking-widest border-zinc-800 text-zinc-500 hover:text-white hover:bg-zinc-800 rounded-none mt-4" 
              onClick={handleDownloadReport}
            >
              <Download className="mr-2 h-4 w-4" /> Download Detailed Report
            </Button>
          </div>
        </div>

        {/* AI Analysis Section */}
        <div className="flex-1 space-y-12">
          <div className="space-y-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-zinc-500">Insights</span>
            <div className="bg-zinc-900/30 border border-zinc-800 p-10">
              <div className="markdown-body">
                <ReactMarkdown>{attempt.feedback}</ReactMarkdown>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-12 pt-12 border-t border-zinc-800">
        <h3 className="text-4xl font-black uppercase tracking-tighter flex items-center gap-4">
          <div className="w-12 h-0.5 bg-emerald-500" />
          Breakdown
        </h3>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {questions.map((q, idx) => {
            const userAnswer = attempt.answers.find(a => a.questionId === q.id);
            const isCorrect = userAnswer?.isCorrect;
            
            return (
              <div key={q.id} className={`p-8 border-2 bg-zinc-900/20 flex flex-col gap-6 ${isCorrect ? 'border-emerald-500/20' : 'border-rose-500/20'}`}>
                <div className="flex justify-between items-start gap-4">
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-zinc-600">QUESTION 0{idx + 1}</span>
                    <h4 className="text-xl font-black uppercase tracking-tighter leading-tight">{q.text}</h4>
                  </div>
                  {isCorrect ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  ) : (
                    <XCircle className="h-6 w-6 text-rose-500" />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = userAnswer?.selectedOptionIndex === optIdx;
                    const isCorrectOpt = optIdx === q.correctAnswerIndex;
                    
                    let variantClasses = "border-zinc-800 text-zinc-500 opacity-50";
                    if (isSelected && isCorrectOpt) variantClasses = "border-emerald-500 bg-emerald-500 text-black opacity-100";
                    else if (isSelected && !isCorrectOpt) variantClasses = "border-rose-500 bg-rose-500/10 text-rose-500 opacity-100";
                    else if (!isSelected && isCorrectOpt) variantClasses = "border-emerald-500 text-emerald-500 opacity-100";

                    return (
                      <div key={optIdx} className={`p-4 border-2 text-[10px] font-bold uppercase tracking-widest flex items-center gap-3 ${variantClasses}`}>
                        {opt}
                      </div>
                    );
                  })}
                </div>
                
                <div className="mt-4 p-6 bg-zinc-950 border border-zinc-800">
                  <p className="text-[8px] font-black uppercase tracking-[0.3em] text-emerald-500 mb-2">Rationale</p>
                  <p className="text-xs text-zinc-400 font-bold uppercase leading-relaxed">{q.explanation}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
