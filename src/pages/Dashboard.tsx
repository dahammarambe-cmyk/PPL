import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, getDocs, where, orderBy, limit } from 'firebase/firestore';
import { Quiz, QuizAttempt } from '../types';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, BookOpen, History, Trophy, Clock, ArrowRight, TrendingUp } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function Dashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!user) return;
      try {
        // Fetch all quizzes
        const quizSnap = await getDocs(query(collection(db, 'quizzes'), orderBy('createdAt', 'desc')));
        const quizList = quizSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Quiz));
        setQuizzes(quizList);

        // Fetch user attempts
        const attemptsSnap = await getDocs(
          query(
            collection(db, 'attempts'), 
            where('userId', '==', user.uid),
            orderBy('timestamp', 'desc')
          )
        );
        const attemptList = attemptsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuizAttempt));
        setAttempts(attemptList);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'dashboard_data');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [user]);

  const chartData = [...attempts].reverse().map(a => ({
    date: new Date(a.timestamp).toLocaleDateString(),
    score: (a.score / a.totalQuestions) * 100
  }));

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 grid grid-cols-12 gap-0 min-h-[calc(100vh-6rem)]">
      {/* Left Panel: Stats (4 cols) */}
      <section className="col-span-12 md:col-span-4 border-r border-zinc-800 flex flex-col p-12 bg-zinc-950">
        <div className="mb-12">
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">01 / User Insights</span>
          <h2 className="text-5xl font-black mt-2 leading-none uppercase tracking-tighter">KNOWLEDGE<br/>CURVE</h2>
        </div>

        <div className="flex flex-col gap-8">
          <div className="bg-zinc-900 p-10 border border-zinc-800 relative overflow-hidden group">
            <div className="relative z-10">
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-500 mb-2">Overall Mastery</p>
              <div className="text-8xl font-black leading-none tracking-tighter">
                {attempts.length > 0 
                  ? Math.round(attempts.reduce((acc, curr) => acc + (curr.score / curr.totalQuestions), 0) / attempts.length * 100)
                  : 0}<span className="text-3xl align-top">%</span>
              </div>
              <p className="text-xs text-zinc-500 mt-6 leading-relaxed max-w-[200px] font-medium uppercase">
                Stable growth across {attempts.length} sessions. Keep pushing.
              </p>
            </div>
            <div className="absolute -right-8 -bottom-8 text-[180px] font-black text-zinc-800/10 pointer-events-none tracking-tighter transition-transform group-hover:scale-110">
              A+
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="border border-zinc-800 p-8 flex flex-col justify-between bg-zinc-900/30">
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Sessions</span>
              <div className="text-4xl font-black tracking-tighter">{attempts.length}</div>
              <div className="text-[9px] uppercase text-zinc-600 tracking-widest mt-2">{attempts.length > 0 ? 'Active Stream' : 'Initial Phase'}</div>
            </div>
            <div className="border border-zinc-800 p-8 flex flex-col justify-between bg-zinc-900/30">
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Correctness</span>
              <div className="text-4xl font-black tracking-tighter">
                {attempts.reduce((acc, curr) => acc + curr.score, 0)}
              </div>
              <div className="w-full bg-zinc-800 h-1 mt-3">
                <div 
                  className="bg-emerald-500 h-full" 
                  style={{ width: `${attempts.length > 0 ? (attempts.reduce((acc, curr) => acc + (curr.score / curr.totalQuestions), 0) / attempts.length * 100) : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="h-[200px] mt-4 border border-zinc-800 p-6 bg-zinc-950">
            {attempts.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <Line 
                    type="monotone" 
                    dataKey="score" 
                    stroke="#10b981" 
                    strokeWidth={4} 
                    dot={false}
                  />
                  <XAxis dataKey="date" hide />
                  <YAxis hide domain={[0, 100]} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Main Panel: Quizzes (8 cols) */}
      <section className="col-span-12 md:col-span-8 flex flex-col">
        <Tabs defaultValue="explore" className="flex-1 flex flex-col">
          <div className="border-b border-zinc-800 p-12 pb-0">
            <div className="flex items-baseline justify-between mb-8">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">02 / Quiz Engine</span>
                <h2 className="text-5xl font-black leading-none uppercase tracking-tighter">AVAILABLE<br/>CHALLENGES</h2>
              </div>
              <TabsList className="bg-transparent border border-zinc-800 rounded-none h-12 p-1 gap-2">
                <TabsTrigger value="explore" className="rounded-none px-6 text-xs font-bold uppercase tracking-widest data-[state=active]:bg-emerald-500 data-[state=active]:text-black">Explore</TabsTrigger>
                <TabsTrigger value="history" className="rounded-none px-6 text-xs font-bold uppercase tracking-widest data-[state=active]:bg-emerald-500 data-[state=active]:text-black">Logs</TabsTrigger>
              </TabsList>
            </div>
          </div>

          <TabsContent value="explore" className="flex-1 p-12 mt-0">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {quizzes.map((quiz) => (
                <div key={quiz.id} className="group border border-zinc-800 bg-zinc-900/20 p-8 flex flex-col gap-6 hover:border-emerald-500/50 transition-all">
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase">{new Date(quiz.createdAt).toLocaleDateString()}</span>
                    <span className="text-[9px] bg-emerald-500/10 text-emerald-500 px-2 py-1 font-bold uppercase tracking-widest">Active</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-3xl font-black leading-none tracking-tighter uppercase group-hover:text-emerald-500 transition-colors">{quiz.title}</h3>
                    <p className="text-sm text-zinc-500 font-bold uppercase leading-tight line-clamp-2">{quiz.description}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between border-t border-zinc-800 pt-6">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{quiz.totalQuestions} Questions</span>
                    <Button 
                      className="bg-white text-black font-black uppercase tracking-tighter h-10 px-6 rounded-none hover:bg-emerald-500 transition-colors"
                      onClick={() => navigate(`/quiz/${quiz.id}`)}
                    >
                      Start
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="history" className="flex-1 p-12 mt-0">
            <div className="border border-zinc-800 divide-y divide-zinc-800">
              {attempts.map((attempt) => (
                <div key={attempt.id} className="p-8 flex items-center justify-between hover:bg-zinc-900/30 transition-colors">
                  <div className="space-y-1">
                    <h4 className="text-xl font-black uppercase tracking-tighter">{attempt.quizTitle}</h4>
                    <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest">
                      {new Date(attempt.timestamp).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-10">
                    <div className="text-right">
                      <p className="text-4xl font-black tracking-tighter">
                        {Math.round((attempt.score/attempt.totalQuestions)*100)}%
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" className="border-zinc-800 rounded-none font-bold uppercase text-[10px] tracking-widest text-zinc-400 hover:text-white" onClick={() => navigate(`/report/${attempt.id}`)}>
                        Review
                      </Button>
                      <Button className="bg-emerald-500 text-black font-black uppercase tracking-tighter rounded-none text-[10px]" onClick={() => navigate(`/quiz/${attempt.quizId}`)}>
                         Retake
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
