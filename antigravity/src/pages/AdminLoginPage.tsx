import { useState, type FormEvent } from 'react';
import type { AppRoute } from '../router';
import { isSupabaseConfigured, signInAdmin } from '../supabase';

interface AdminLoginPageProps {
  onLoggedIn: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function AdminLoginPage({ onLoggedIn, onNavigate }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    const res = await signInAdmin(email, password);
    setLoading(false);
    if (res.error) {
      setErr(res.error);
      return;
    }
    onLoggedIn();
    onNavigate({ page: 'admin' });
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <span className="tb-logo">A</span>
          <div>
            <h1>주보 스튜디오 관리자</h1>
            <p>교회 주보 작성 · 로테이션 데이터 · 시즌 디자인</p>
          </div>
        </div>

        {!isSupabaseConfigured ? (
          <div className="login-local-box">
            <strong>로컬 모드로 실행 중입니다</strong>
            <p>
              <code>VITE_SUPABASE_URL</code>과 <code>VITE_SUPABASE_ANON_KEY</code> 환경변수가 설정되면
              Supabase 관리자 로그인과 클라우드 동기화가 자동으로 활성화됩니다.
            </p>
            <div className="login-actions">
              <button type="button" className="btn-sm primary-sm" onClick={() => onNavigate({ page: 'admin' })}>
                로컬 모드로 스튜디오 열기
              </button>
              <button type="button" className="btn-sm" onClick={() => onNavigate({ page: 'viewer' })}>
                교인용 뷰어 보기
              </button>
            </div>
          </div>
        ) : (
          <form className="login-form" onSubmit={handleSubmit}>
            <label className="cd-field">
              <span>관리자 아이디 또는 이메일</span>
              <input
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="아이디 또는 이메일 입력"
              />
            </label>
            <label className="cd-field">
              <span>비밀번호</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            {err && <p className="login-err">{err}</p>}
            <button type="submit" className="btn-sm primary-sm login-submit" disabled={loading}>
              {loading ? '로그인 중…' : '관리자 로그인'}
            </button>
            <button type="button" className="login-viewer-link" onClick={() => onNavigate({ page: 'viewer' })}>
              교인용 주보 뷰어로 이동 →
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
