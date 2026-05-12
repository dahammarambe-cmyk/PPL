import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Trophy, LogOut, LayoutDashboard, Settings, PlusCircle, Menu, X, BarChart2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, getDocs } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export default function Navbar() {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [stats, setStats] = useState<{ quizzes: number } | null>(null);

  useEffect(() => {
    async function fetchStats() {
      if (!user) return;
      try {
        const snap = await getDocs(collection(db, 'quizzes'));
        setStats({ quizzes: snap.size });
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, 'quizzes_stats');
      }
    }
    if (isOpen) fetchStats();
  }, [isOpen, user]);

  if (!user) return null;

  const toggle = () => setIsOpen(!isOpen);

  return (
    <>
      <Button 
        variant="outline" 
        size="icon" 
        onClick={toggle}
        className="fixed top-8 left-8 z-[60] bg-white border-zinc-200 shadow-xl rounded-none w-14 h-14 hover:bg-emerald-50 hover:border-emerald-200 transition-all group"
      >
        <Menu className="h-6 w-6 text-black group-hover:text-emerald-500 transition-colors" />
      </Button>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={toggle}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70]"
            />
            <motion.nav 
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="w-80 h-screen border-r border-zinc-200 bg-white fixed top-0 left-0 z-[80] flex flex-col p-10 shadow-2xl"
            >
              <div className="flex justify-between items-start mb-16">
                <Link to="/dashboard" onClick={toggle}>
                  <h1 className="text-4xl font-black tracking-tighter uppercase leading-none text-black">
                    QUIZ<br/>MASTER<span className="text-emerald-500">.</span>
                  </h1>
                </Link>
                <Button variant="ghost" size="icon" onClick={toggle} className="text-zinc-400 hover:text-black">
                  <X className="h-6 w-6" />
                </Button>
              </div>

              <div className="flex-1 flex flex-col gap-10">
                <div className="space-y-4">
                  <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400">Navigation</span>
                  <div className="flex flex-col gap-4">
                    <Link 
                      to="/dashboard" 
                      onClick={toggle}
                      className={`text-xs font-bold uppercase tracking-widest transition-all py-3 border-l-4 pl-6 flex items-center gap-4
                        ${location.pathname === '/dashboard' ? 'text-emerald-500 border-emerald-500 bg-emerald-50/30' : 'text-black hover:text-emerald-500 border-transparent hover:pl-8'}
                      `}
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Dashboard
                    </Link>
                    
                    <Link 
                      to="/create" 
                      onClick={toggle}
                      className={`text-xs font-bold uppercase tracking-widest transition-all py-3 border-l-4 pl-6 flex items-center gap-4
                        ${location.pathname === '/create' ? 'text-emerald-500 border-emerald-500 bg-emerald-50/30' : 'text-black hover:text-emerald-500 border-transparent hover:pl-8'}
                      `}
                    >
                      <PlusCircle className="h-4 w-4" />
                      Ingest Data
                    </Link>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-zinc-50">
                   <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400">Analysis Insights</span>
                   <div className="px-6 space-y-4">
                     <div className="flex items-center justify-between">
                       <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Active Quizzes</span>
                       <span className="text-xl font-black text-emerald-500">
                         {stats ? stats.quizzes : '--'}
                       </span>
                     </div>
                     <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest italic leading-relaxed">System integrity nominal. All modules synchronized.</p>
                   </div>
                </div>
              </div>

              <div className="mt-auto pt-10 border-t border-zinc-100 flex flex-col gap-6">
                <div className="flex items-center gap-4 bg-zinc-50 p-4">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-black leading-none mb-1">{profile?.displayName}</span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-500 leading-none">
                      {profile?.role}
                    </span>
                  </div>
                </div>
                
                <Button 
                  variant="outline" 
                  onClick={signOut} 
                  className="w-full justify-start gap-4 border-zinc-200 text-zinc-500 hover:text-rose-500 hover:border-rose-200 hover:bg-rose-50 transition-all font-bold uppercase tracking-widest text-[10px] h-14 rounded-none px-6"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
