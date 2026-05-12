import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Trophy, ArrowRight, ShieldCheck, Sparkles, FileSearch, Zap } from 'lucide-react';
import { motion } from 'motion/react';

export default function Home() {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (user) {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  if (user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white overflow-hidden flex flex-col items-center justify-center">
      <div className="container mx-auto px-8 relative">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="space-y-4">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-xs font-bold uppercase tracking-[0.4em] text-emerald-500"
            >
              01 / The Core Engine
            </motion.div>
            
            <motion.h1 
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-7xl md:text-[10rem] font-black tracking-tighter leading-[0.8] uppercase text-balance"
            >
              MASTER ANY<br/>
              <span className="text-emerald-500">DOCUMENT.</span>
            </motion.h1>
          </div>

          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-xl md:text-2xl text-zinc-500 max-w-2xl font-bold uppercase tracking-tight leading-none"
          >
            Turn complex material into high-stakes MCQ assessments with Gemini AI. Ingest, Analyze, and Retain.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="flex flex-col sm:flex-row items-center gap-6"
          >
            <Button size="lg" className="h-20 px-12 text-2xl font-black uppercase rounded-none bg-emerald-500 hover:bg-emerald-400 text-black tracking-tighter" onClick={login} disabled={loading}>
              Get Started
            </Button>
            <Button size="lg" variant="outline" className="h-20 px-12 text-2xl font-black uppercase rounded-none border-zinc-800 text-white hover:bg-zinc-800 tracking-tighter" onClick={login}>
              Sign In
            </Button>
          </motion.div>
        </div>
      </div>

      <footer className="absolute bottom-10 left-10 text-[10px] font-bold uppercase tracking-widest text-zinc-700">
        © 2024 QUIZMASTER CORE / V0.1
      </footer>
    </div>
  );
}
