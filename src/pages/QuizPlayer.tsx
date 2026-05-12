import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, getDocs, doc, getDoc, addDoc } from 'firebase/firestore';
import { Question, Quiz } from '../types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Loader2, ArrowRight, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { generateQuizReport } from '../services/gemini';
import { toast } from 'sonner';

export default function QuizPlayer() {
  const { quizId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    async function fetchQuiz() {
      if (!quizId) return;
      try {
        const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
        if (!quizSnap.exists()) {
          toast.error("Quiz not found");
          return navigate('/dashboard');
        }
        setQuiz({ id: quizSnap.id, ...quizSnap.data() } as Quiz);

        const qSnap = await getDocs(collection(db, 'quizzes', quizId, 'questions'));
        const qList = qSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question));
        setQuestions(qList);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `quizzes/${quizId}`);
      } finally {
        setLoading(false);
      }
    }
    fetchQuiz();
  }, [quizId]);

  const handleSelect = (optionIndex: number) => {
    if (selectedAnswers[currentIdx] !== undefined) return;
    setSelectedAnswers(prev => ({ ...prev, [currentIdx]: optionIndex }));
    setShowFeedback(true);
  };

  const handleNext = () => {
    if (currentIdx < questions.length - 1) {
      setCurrentIdx(currentIdx + 1);
      setShowFeedback(selectedAnswers[currentIdx + 1] !== undefined);
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      setCurrentIdx(currentIdx - 1);
      setShowFeedback(selectedAnswers[currentIdx - 1] !== undefined);
    }
  };

  const handleSubmit = async () => {
    if (Object.keys(selectedAnswers).length < questions.length) {
      if (!confirm("You haven't answered all questions. Submit anyway?")) return;
    }

    setSubmitting(true);
    try {
      let score = 0;
      const processedAnswers = questions.map((q, idx) => {
        const selected = selectedAnswers[idx];
        const isCorrect = selected === q.correctAnswerIndex;
        if (isCorrect) score++;
        return {
          questionId: q.id,
          selectedOptionIndex: selected ?? -1,
          isCorrect
        };
      });

      // Generate AI feedback using Gemini
      const feedback = await generateQuizReport(quiz?.title || "Quiz", score, questions.length, processedAnswers);

      const attemptData = {
        userId: user?.uid,
        quizId: quizId,
        quizTitle: quiz?.title,
        score,
        totalQuestions: questions.length,
        answers: processedAnswers,
        feedback,
        timestamp: new Date().toISOString()
      };

      const attemptRef = await addDoc(collection(db, 'attempts'), attemptData);
      navigate(`/report/${attemptRef.id}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'attempts');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="h-[80vh] flex flex-col items-center justify-center space-y-4">
        <AlertCircle className="h-12 w-12 text-muted-foreground" />
        <p className="text-xl text-muted-foreground">This quiz has no questions yet.</p>
        <Button onClick={() => navigate('/dashboard')}>Go Back</Button>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];
  const progress = ((currentIdx + 1) / questions.length) * 100;

  return (
    <div className="container mx-auto py-12 px-8 max-w-5xl space-y-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b-4 border-zinc-800 pb-10 gap-8">
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-emerald-500">Active Session</span>
          <h1 className="text-6xl font-black uppercase tracking-tighter leading-none">{quiz?.title}</h1>
        </div>
        <div className="w-full md:w-80 space-y-3">
          <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            <span>Question {currentIdx + 1} / {questions.length}</span>
            <span>{Math.round(progress)}% Complete</span>
          </div>
          <div className="h-4 bg-zinc-900 border border-zinc-800">
            <div 
              className="bg-emerald-500 h-full transition-all duration-500" 
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={currentIdx}
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -50 }}
          className="grid grid-cols-12 gap-10"
        >
          <div className="col-span-12 md:col-span-7 space-y-10">
            <div className="space-y-6">
              <span className="text-8xl font-black text-zinc-800 leading-none">0{currentIdx + 1}</span>
              <h2 className="text-4xl font-black uppercase tracking-tighter leading-tight bg-gradient-to-r from-white to-zinc-500 bg-clip-text text-transparent">
                {currentQuestion.text}
              </h2>
            </div>

            <div className="space-y-3">
              {currentQuestion.options.map((option, idx) => {
                const isSelected = selectedAnswers[currentIdx] === idx;
                const isCorrect = idx === currentQuestion.correctAnswerIndex;
                const isAnswered = selectedAnswers[currentIdx] !== undefined;
                
                let buttonClass = "border-zinc-800 bg-zinc-900/50 hover:border-zinc-500 text-zinc-400 hover:text-white";
                if (isAnswered) {
                  if (isCorrect) buttonClass = "border-emerald-500 bg-emerald-500 text-black";
                  else if (isSelected) buttonClass = "border-rose-500 bg-rose-500 text-white";
                  else buttonClass = "border-zinc-900 bg-zinc-950 text-zinc-700 opacity-50 cursor-default";
                }

                return (
                  <button
                    key={idx}
                    disabled={isAnswered}
                    onClick={() => handleSelect(idx)}
                    className={`w-full text-left p-6 transition-all duration-200 border-2 flex items-center justify-between group ${buttonClass}`}
                  >
                    <span className="text-xl font-black uppercase tracking-tighter">{option}</span>
                    {isAnswered && isCorrect && <CheckCircle2 className="h-6 w-6" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="col-span-12 md:col-span-5 flex flex-col justify-end gap-10 bg-zinc-900/20 p-10 border border-zinc-800 h-fit self-end text-white min-h-[400px]">
            <div className="space-y-6 flex-1">
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-600">Status</span>
                {selectedAnswers[currentIdx] !== undefined ? (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <p className={`text-2xl font-black uppercase tracking-tighter ${selectedAnswers[currentIdx] === currentQuestion.correctAnswerIndex ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {selectedAnswers[currentIdx] === currentQuestion.correctAnswerIndex ? 'Correct Invariant' : 'Structural Error'}
                    </p>
                    <div className="mt-4 p-6 bg-zinc-950 border border-zinc-800">
                      <p className="text-[8px] font-black uppercase tracking-[0.3em] text-emerald-500 mb-2">Technical Rationale</p>
                      <p className="text-xs text-zinc-500 font-bold uppercase leading-relaxed">{currentQuestion.explanation}</p>
                    </div>
                  </motion.div>
                ) : (
                  <p className="text-xs text-zinc-500 font-bold uppercase">Awaiting input selection to validate knowledge module.</p>
                )}
              </div>
            </div>
            
            <div className="flex gap-4">
              <Button 
                variant="outline" 
                onClick={handlePrev} 
                disabled={currentIdx === 0}
                className="flex-1 h-16 rounded-none border-zinc-800 font-black uppercase tracking-widest text-xs hover:bg-zinc-800"
              >
                Prev
              </Button>

              {currentIdx === questions.length - 1 ? (
                <Button 
                  onClick={handleSubmit} 
                  disabled={submitting || selectedAnswers[currentIdx] === undefined} 
                  className="flex-1 h-16 rounded-none bg-emerald-500 text-black font-black uppercase tracking-widest text-xs hover:bg-emerald-400 shadow-xl shadow-emerald-500/10"
                >
                  {submitting ? 'LOGGING...' : 'TERMINATE'}
                </Button>
              ) : (
                <Button 
                  onClick={handleNext} 
                  disabled={selectedAnswers[currentIdx] === undefined}
                  className="flex-1 h-16 rounded-none bg-white text-black font-black uppercase tracking-widest text-xs hover:bg-emerald-500 disabled:opacity-30"
                >
                  Next
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
