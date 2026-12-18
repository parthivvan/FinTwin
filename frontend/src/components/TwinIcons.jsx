import {
  BarChart3,
  TrendingUp,
  Home,
  GraduationCap,
  Briefcase,
  TrendingDown,
  Car,
  Wallet,
  Landmark,
  ShieldCheck,
  Target,
} from 'lucide-react';
export function ScenarioIcon({ id, size = 18 }) {
  const icons = {
    baseline: BarChart3,
    inflation: TrendingUp,
    home: Home,
    mba: GraduationCap,
    jobloss: Briefcase,
    downturn: TrendingDown,
    vehicle: Car,
  };
  const Icon = icons[id] || BarChart3;
  return <Icon size={size} aria-hidden="true" />;
}
export function AgentIcon({ id, size = 20 }) {
  const icons = { spending: Wallet, investment: Landmark, risk: ShieldCheck, goal: Target };
  const Icon = icons[id] || Target;
  return <Icon size={size} aria-hidden="true" />;
}
