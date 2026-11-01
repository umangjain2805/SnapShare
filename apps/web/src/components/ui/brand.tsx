import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
export function Brand() {
  return <Link to="/" className="brand" aria-label="SnapShare home"><span className="brand-icon" aria-hidden="true"><Zap size={21} fill="currentColor" /></span><span>SnapShare</span><span className="brand-tag">private workspace</span></Link>;
}
