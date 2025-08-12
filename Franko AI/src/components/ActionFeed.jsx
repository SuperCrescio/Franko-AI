
import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Zap, Clock } from 'lucide-react';

const mockActions = [
  {
    id: 1,
    tool: 'get-time-date',
    status: 'success',
    input: {},
    output: { date: 'martedì, 12 agosto 2025', time: '14:32:15' },
    timestamp: new Date(Date.now() - 1000 * 10),
  },
  {
    id: 2,
    tool: 'get-weather',
    status: 'pending',
    input: { location: 'Roma' },
    output: null,
    timestamp: new Date(Date.now() - 1000 * 5),
  },
  {
    id: 3,
    tool: 'google-calendar',
    status: 'error',
    input: {},
    output: { error: 'Autenticazione richiesta.' },
    timestamp: new Date(Date.now() - 1000 * 2),
  },
];

const iconMap = {
  success: <CheckCircle2 className="w-5 h-5 text-green-500" />,
  error: <AlertTriangle className="w-5 h-5 text-red-500" />,
  pending: <Clock className="w-5 h-5 text-amber-500 animate-spin" />,
  default: <Zap className="w-5 h-5 text-slate-500" />,
};

const ActionFeed = () => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="bg-white/80 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-slate-200/80"
    >
      <h2 className="text-xl font-bold text-slate-800 mb-4">Azioni Recenti</h2>
      <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
        {mockActions.slice().reverse().map((action, index) => (
          <motion.div
            key={action.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: index * 0.1 }}
            className="p-4 bg-slate-50 rounded-lg border border-slate-200/80"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                {iconMap[action.status] || iconMap.default}
                <span className="font-semibold text-slate-700">{action.tool}</span>
              </div>
              <span className="text-xs text-slate-400">{action.timestamp.toLocaleTimeString()}</span>
            </div>
            <div className="text-xs text-slate-500 mt-2 pl-8 space-y-1">
              <p><span className="font-medium">Input:</span> {JSON.stringify(action.input)}</p>
              <p><span className="font-medium">Output:</span> {JSON.stringify(action.output)}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
};

export default ActionFeed;
