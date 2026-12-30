'use client'

import React, { useState, useEffect } from 'react'
import { Sparkles, ArrowRight, AlertCircle, Eye, EyeOff, KeyRound, ArrowLeft } from 'lucide-react'
import { authClient } from '@/lib/auth/client'

interface LoginPageProps {
  onLogin: () => void;
  initialError?: string;
}

export function LoginPage({ onLogin, initialError }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(initialError || '')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    if (initialError) {
      setError(initialError)
    }
  }, [initialError])

  const [showPassword, setShowPassword] = useState(false)
  const [view, setView] = useState<'login' | 'forgot-password'>('login')

  const [workspaceLogo, setWorkspaceLogo] = useState('/haisys-logo.png')
  const [workspaceName, setWorkspaceName] = useState('Welcome back')

  useEffect(() => {
    const loadProfile = () => {
      const stored = localStorage.getItem('workspace_profile')
      if (stored) {
        try {
          const parsed = JSON.parse(stored)
          if (parsed.logo && parsed.logo !== '/logohm.jpeg' && parsed.logo !== '/logohm-transparent.png') {
            setWorkspaceLogo(parsed.logo)
          }
          if (parsed.name) setWorkspaceName(`Welcome to ${parsed.name}`)
        } catch (e) {}
      }
    }
    loadProfile()
    window.addEventListener('workspace-profile-updated', loadProfile)
    return () => window.removeEventListener('workspace-profile-updated', loadProfile)
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    
    try {
      console.log("Attempting sign in with email:", email);
      const { data, error: authError } = await authClient.signIn.email({
          email,
          password,
      });
      console.log("Sign in response:", { data, authError });
      
      if (authError) {
        console.error("Auth error:", authError);
        setError(authError.message || 'Invalid credentials. Please try again.')
      } else if (data) {
        console.log("Login successful, user data:", data.user);
        if ((data.user as any).status === 'resign') {
          await authClient.signOut()
          setError('Anda sudah resign mohon hubungi admin')
          return
        }
        // Save user data to localStorage with full role & permissions from /api/auth/me if available
        try {
          const meRes = await fetch('/api/auth/me')
          if (meRes.ok) {
            const meData = await meRes.json()
            if (meData?.user) {
              localStorage.setItem('auth_user', JSON.stringify(meData.user))
            } else {
              localStorage.setItem('auth_user', JSON.stringify(data.user))
            }
          } else {
            localStorage.setItem('auth_user', JSON.stringify(data.user))
          }
        } catch (e) {
          localStorage.setItem('auth_user', JSON.stringify(data.user))
        }
        localStorage.setItem('play_welcome_voice', 'true')
        
        try {
          const userDisplayName = (data.user as any).name || `${(data.user as any).firstname || ''} ${(data.user as any).lastname || ''}`.trim() || data.user.email;
          await fetch('/api/activity-log', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              activityType: 'login', 
              description: `User ${userDisplayName} logged in via email`, 
              userId: (data.user as any).id 
            })
          });
        } catch (e) {
          console.error('Failed to log login activity', e);
        }

        onLogin()
      }
    } catch (err) {
      setError('Network error. Please check your connection.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    setSuccessMsg('')
    try {
      const { error: resetError } = await (authClient as any).forgetPassword({
        email,
        redirectTo: window.location.origin + '/reset-password'
      })
      if (resetError) {
        setError(resetError.message || 'Failed to send reset link.')
      } else {
        setSuccessMsg('Tautan reset password telah dikirim ke email Anda.')
        setTimeout(() => setView('login'), 3000)
      }
    } catch (err) {
      setError('Network error. Please check your connection.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="dark min-h-screen flex items-center justify-center bg-[#0a0a0a] text-foreground relative overflow-hidden">
      
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/20 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-500/20 blur-[120px]" />
      </div>

      <div className="absolute inset-0 overflow-hidden z-0 pointer-events-none">
        {[
          { top: '5%', left: '10%', size: 'w-32 md:w-48', duration: '45s' },
          { top: '15%', right: '10%', size: 'w-40 md:w-56', duration: '55s' },
          { top: '45%', left: '5%', size: 'w-24 md:w-40', duration: '35s' },
          { top: '55%', right: '5%', size: 'w-32 md:w-52', duration: '40s' },
          { bottom: '10%', left: '20%', size: 'w-36 md:w-60', duration: '60s' },
          { bottom: '15%', right: '25%', size: 'w-28 md:w-48', duration: '50s' },
          { top: '35%', left: '35%', size: 'w-64 md:w-96', duration: '80s', opacity: 'opacity-10' },
        ].map((pos, i) => (
          <img
            key={i}
            src="/footer.png"
            alt=""
            className={`absolute object-contain opacity-20 animate-spin ${pos.size} ${pos.opacity || ''}`}
            style={{
              top: pos.top,
              left: pos.left,
              right: pos.right,
              bottom: pos.bottom,
              animationDuration: pos.duration,
              animationDirection: i % 2 === 0 ? 'normal' : 'reverse'
            }}
          />
        ))}
      </div>

      <div className="w-full max-w-md p-6 sm:p-10 z-10 relative animate-in fade-in zoom-in-95 duration-500">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="flex h-20 w-64 items-center justify-center mb-3 overflow-hidden">
            <img src={workspaceLogo} alt="HAISYS Logo" className="w-full h-auto object-contain" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{workspaceName}</h1>
          <p className="text-sm text-muted-foreground mt-2">Enter your credentials to access your workspace</p>
        </div>

        {error && (
          <div className="mb-6 flex items-center gap-3 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-sm text-red-500 animate-in slide-in-from-top-2 fade-in">
            <AlertCircle className="size-5 shrink-0" />
            <p className="leading-snug">{error}</p>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 flex items-center gap-3 rounded-lg border border-green-500/50 bg-green-500/10 p-4 text-sm text-green-500 animate-in slide-in-from-top-2 fade-in">
            <AlertCircle className="size-5 shrink-0" />
            <p className="leading-snug">{successMsg}</p>
          </div>
        )}

        {view === 'forgot-password' ? (
          <form onSubmit={handleForgotPassword} className="space-y-4 animate-in slide-in-from-right-4 fade-in">
            <div className="space-y-2">
              <label className="text-sm font-medium">Email address</label>
              <input 
                type="email" 
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-border bg-background/50 backdrop-blur-sm px-4 py-2.5 text-sm outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
            
            <button 
              type="submit" 
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-70 mt-6 shadow-sm"
            >
              {isLoading ? (
                <span className="size-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              ) : (
                <><KeyRound className="size-4" /> Send Reset Link</>
              )}
            </button>
            
            <button 
              type="button"
              onClick={() => { setView('login'); setError(''); setSuccessMsg(''); }}
              className="w-full flex items-center justify-center gap-2 mt-4 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="size-4" /> Back to Login
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4 animate-in slide-in-from-left-4 fade-in">
          <div className="space-y-2">
            <label className="text-sm font-medium">Email address</label>
            <input 
              type="email" 
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-lg border border-border bg-background/50 backdrop-blur-sm px-4 py-2.5 text-sm outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Password</label>
              <button type="button" onClick={() => { setView('forgot-password'); setError(''); setSuccessMsg(''); }} className="text-xs font-medium text-primary hover:underline">Forgot password?</button>
            </div>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-border bg-background/50 backdrop-blur-sm px-4 py-2.5 pr-10 text-sm outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-70 mt-6 shadow-sm"
          >
            {isLoading ? (
              <span className="size-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
            ) : (
              <>Sign in <ArrowRight className="size-4" /></>
            )}
          </button>
        </form>
        )}

      </div>
    </div>
  )
}
