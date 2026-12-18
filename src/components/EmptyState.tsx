import { Link } from 'react-router-dom';
export function EmptyState({ title, text, href = '/', action = 'Explore markets' }: { title: string; text: string; href?: string; action?: string }) { return <div className="empty-state"><span aria-hidden="true">✧</span><h2>{title}</h2><p>{text}</p><Link className="button button-primary" to={href}>{action}</Link></div>; }
