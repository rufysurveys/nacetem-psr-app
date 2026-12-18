import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { CadreRank } from '../types';
import { FEDERAL_MINISTRIES_AND_AGENCIES } from '../data/ministriesAndAgencies';
import { supabase, cloudDatabaseService } from '../services/supabase';
import { tournamentLink } from '../services/roomLinks';
import { compressImageFile } from '../utils/imageCompressor';
import { CURATED_AVATARS } from '../data/curatedAvatars';
import { ShieldCheck, Mail, Building2, User, Sparkles, Zap, Users, Globe, Camera, CheckCircle2, RefreshCw, Lock, LogIn, UserPlus, ExternalLink, AlertCircle, Eye, EyeOff } from 'lucide-react';

export const AuthPage: React.FC = () => {
  const { loginWithDomain, setCompetitionMode } = useStore();

  // Auth Tab: 'signup' | 'signin' | 'forgot_password' | 'reset_password'
  const [authTab, setAuthTab] = useState<'signup' | 'signin' | 'forgot_password' | 'reset_password'>('signup');

  // Multi-step Registration State: 'form' | 'verification_pending' | 'verified_success'
  const [regStep, setRegStep] = useState<'form' | 'verification_pending' | 'verified_success'>('form');

  // --- SIGN UP FORM STATE ---
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // Avatar / Custom Photo Upload State
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string>(CURATED_AVATARS[0].url);
  const [customPhotoPreview, setCustomPhotoPreview] = useState<string | null>(null);
  const [customPhotoFile, setCustomPhotoFile] = useState<File | null>(null);

  // Dependent Dropdowns: Ministry -> Agency -> Department
  const [selectedMinistry, setSelectedMinistry] = useState<string>(
    'Federal Ministry of Innovation, Science and Technology'
  );

  const availableAgencies = useMemo(() => {
    const minObj = FEDERAL_MINISTRIES_AND_AGENCIES.find(m => m.ministry === selectedMinistry);
    return minObj ? minObj.agencies : [];
  }, [selectedMinistry]);

  const [selectedAgency, setSelectedAgency] = useState<string>(
    'National Centre for Technology Management (NACETEM)'
  );
  const [department, setDepartment] = useState('');
  const [selectedCadreOption, setSelectedCadreOption] = useState<string>('Assistant Director (GL 15)');
  const [customCadreInput, setCustomCadreInput] = useState<string>('');
  const [selectedCadre, setSelectedCadre] = useState<CadreRank>('Assistant Director (GL 15)');

  // Form Processing & Errors
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signUpError, setSignUpError] = useState<string | null>(null);

  // --- SIGN IN FORM STATE ---
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  // --- FORGOT & RESET PASSWORD STATE ---
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // --- EMAIL VERIFICATION STATE ---
  const [isResending, setIsResending] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [duplicateAccountEmail, setDuplicateAccountEmail] = useState<string | null>(null);

  const getAuthRedirectUrl = (mode?: 'recovery') => {
    if (mode === 'recovery') return `${window.location.origin}#type=recovery`;
    const invitedGame = new URLSearchParams(window.location.search).get('match');
    return invitedGame ? tournamentLink(invitedGame) : window.location.origin;
  };

  const formatEmailDispatchError = (rawMessage: string, context: 'signup' | 'resend' | 'reset'): string => {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('rate limit') || lower.includes('security purposes') || lower.includes('too many')) {
      return context === 'signup'
        ? 'Email dispatch rate limit reached by Supabase Auth (default mailer allows only 2 emails/hour). Configure Custom SMTP in Supabase Dashboard (Authentication -> SMTP Settings) for reliable email delivery, or disable "Confirm email" under Authentication -> Providers -> Email for instant registration.'
        : 'Email dispatch rate limit reached. Please wait 60 seconds before retrying, or configure Custom SMTP in Supabase Dashboard (Authentication -> SMTP Settings).';
    }
    if (lower.includes('sending confirmation email') || lower.includes('sending recovery email') || lower.includes('smtp') || lower.includes('unexpected_failure')) {
      return 'Supabase could not send the verification email because Custom SMTP is not configured (or rejected the recipient). Configure Custom SMTP in Supabase Dashboard (Authentication -> SMTP Settings) or disable "Confirm email" under Authentication -> Providers -> Email.';
    }
    return rawMessage;
  };

  const handleMinistryChange = (ministryName: string) => {
    setSelectedMinistry(ministryName);
    const minObj = FEDERAL_MINISTRIES_AND_AGENCIES.find(m => m.ministry === ministryName);
    if (minObj && minObj.agencies.length > 0) {
      setSelectedAgency(minObj.agencies[0]);
    } else {
      setSelectedAgency(`${ministryName} Headquarters`);
    }
  };

  // Custom File Image Upload Handler
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCustomPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setCustomPhotoPreview(result);
        setSelectedAvatarUrl(result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Listen for Email Confirmation & Password Reset Link Redirects
  useEffect(() => {
    const processRecoverySession = async () => {
      const hash = window.location.hash;
      const search = window.location.search;
      const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.substring(1) : hash);
      const searchParams = new URLSearchParams(search);

      const urlErrorDesc = hashParams.get('error_description') || searchParams.get('error_description');
      const urlError = hashParams.get('error') || searchParams.get('error');
      if (urlErrorDesc || urlError) {
        setAuthTab('signin');
        setSignInError(urlErrorDesc ? urlErrorDesc.replace(/\+/g, ' ') : 'Email verification link is invalid or has expired. Please sign in or request a new link.');
        return;
      }

      if (hash.includes('type=recovery') || search.includes('type=recovery') || hash.includes('access_token')) {
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const type = hashParams.get('type') || searchParams.get('type');

        if (accessToken && refreshToken) {
          try {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken
            });
          } catch (e) {
            console.warn('Set recovery session notice:', e);
          }
        }

        if (type === 'recovery' || hash.includes('type=recovery')) {
          setAuthTab('reset_password');
        } else if (type === 'signup' || hash.includes('type=signup')) {
          setRegStep('verified_success');
          const { data } = await supabase.auth.getSession();
          if (data.session?.user) {
            const u = data.session.user;
            const meta = u.user_metadata || {};
            const name = meta.full_name || u.email?.split('@')[0] || 'Civil Servant';
            const mda = meta.agency || meta.ministry || 'Federal Civil Service';
            const cadre = meta.cadre || 'Senior Executive Officer (GL 10)';
            const dept = meta.department || 'Administration';
            const avatar = meta.avatar_url || CURATED_AVATARS[0].url;

            if (useStore.getState().user?.id !== u.id) {
              loginWithDomain(u.email || '', name, mda, cadre, dept, avatar, u.id);
            }
          }
        }
      }
    };

    void processRecoverySession();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthTab('reset_password');
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [loginWithDomain]);

  // SUPABASE DISPATCH PASSWORD RESET LINK
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetMessage(null);

    if (!resetEmail) {
      setResetError('Please enter your official email address.');
      return;
    }

    setIsSubmitting(true);

    try {
      const redirectUrl = getAuthRedirectUrl('recovery');
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim().toLowerCase(), {
        redirectTo: redirectUrl
      });

      if (error) {
        setResetError(formatEmailDispatchError(error.message, 'reset'));
      } else {
        setResetMessage(`Password reset instructions have been dispatched to ${resetEmail.trim().toLowerCase()}. Please check your email inbox.`);
      }
    } catch (err: any) {
      setResetError(err.message || 'Failed to dispatch password reset link.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // SUPABASE UPDATE USER PASSWORD
  const handleUpdatePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetMessage(null);

    if (!newPassword || newPassword.length < 6) {
      setResetError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Verify active session or extract from URL hash
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        const hash = window.location.hash;
        const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.substring(1) : hash);
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');

        if (accessToken && refreshToken) {
          const { error: setSessionErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken
          });
          if (setSessionErr) {
            setResetError('Your password recovery link has expired or is invalid. Please request a new reset link.');
            setIsSubmitting(false);
            return;
          }
        } else {
          setResetError('Your password recovery link has expired or is invalid. Please request a new reset link.');
          setIsSubmitting(false);
          return;
        }
      }

      // 2. Update user password in Supabase Auth
      const { error } = await supabase.auth.updateUser({ password: newPassword });

      if (error) {
        if (error.message.toLowerCase().includes('session') || error.message.toLowerCase().includes('auth session missing')) {
          setResetError('Your password recovery link has expired or is invalid. Please request a new reset link.');
        } else {
          setResetError(error.message);
        }
      } else {
        setResetMessage('✓ Password updated successfully! Redirecting to Sign In...');
        setTimeout(async () => {
          await supabase.auth.signOut();
          setAuthTab('signin');
          setResetMessage(null);
          setResetError(null);
          setNewPassword('');
          setConfirmNewPassword('');
        }, 2000);
      }
    } catch (err: any) {
      setResetError(err.message || 'Failed to update password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // REAL SUPABASE SIGN UP SUBMIT
  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignUpError(null);
    setDuplicateAccountEmail(null);
    setVerificationError(null);
    setVerificationMessage(null);

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName || !normalizedEmail || !password) {
      setSignUpError('Please complete all required fields.');
      return;
    }

    if (password.length < 6) {
      setSignUpError('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);

    try {
      const redirectUrl = getAuthRedirectUrl();
      const finalCadre = (customCadreInput.trim() || selectedCadre || 'Officer').trim();

      // 1. Determine initial avatar URL (compress file if custom photo chosen)
      let initialAvatarUrl = customPhotoPreview || selectedAvatarUrl;
      if (customPhotoFile) {
        try {
          initialAvatarUrl = await compressImageFile(customPhotoFile, 250, 0.8);
        } catch (e) {}
      }

      // Keep auth user_metadata compact so signUp never fails due to large base64 payloads
      const metadataAvatarUrl = initialAvatarUrl.startsWith('data:image/')
        ? CURATED_AVATARS[0].url
        : initialAvatarUrl;

      // 2. Supabase Auth Sign Up (Triggers real confirmation email dispatch)
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: trimmedName,
            ministry: selectedMinistry,
            agency: selectedAgency,
            department: department || 'Administration',
            cadre: finalCadre,
            avatar_url: metadataAvatarUrl
          }
        }
      });

      if (error) {
        setSignUpError(formatEmailDispatchError(error.message, 'signup'));
        setIsSubmitting(false);
        return;
      }

      const user = data.user;
      if (!user) {
        setSignUpError('Could not initialize user registration.');
        setIsSubmitting(false);
        return;
      }

      // Supabase returns identities = [] without sending an email when the email already exists
      if (Array.isArray(user.identities) && user.identities.length === 0) {
        setEmail(normalizedEmail);
        setDuplicateAccountEmail(normalizedEmail);
        setSignUpError(
          `An account for ${normalizedEmail} is already registered. No new signup email is sent for existing accounts. If you have not confirmed your email yet, use "Resend Verification Email" below, or Sign In.`
        );
        setIsSubmitting(false);
        return;
      }

      setEmail(normalizedEmail);

      // Preserve custom photo locally so App.tsx can upload it to Storage as soon as session activates
      try {
        localStorage.setItem(`user_avatar_${user.id}`, initialAvatarUrl);
        if (initialAvatarUrl.startsWith('data:image/')) {
          localStorage.setItem(`pending_avatar_${normalizedEmail}`, initialAvatarUrl);
        }
      } catch (e) {}

      // 3. Upload Custom Profile Photo & save profile immediately only when an active session is present
      let finalAvatarUrl = initialAvatarUrl;
      if (data.session && customPhotoFile) {
        try {
          const uploadedUrl = await cloudDatabaseService.uploadProfilePhoto(user.id, customPhotoFile);
          if (uploadedUrl) {
            finalAvatarUrl = uploadedUrl;
            localStorage.setItem(`user_avatar_${user.id}`, finalAvatarUrl);
            localStorage.removeItem(`pending_avatar_${normalizedEmail}`);
          }
        } catch (uploadError) {
          console.info('Profile photo stored as compressed thumbnail during signup:', uploadError);
        }
      }

      const fullOrgName = selectedAgency && selectedAgency !== `${selectedMinistry} Headquarters`
        ? selectedAgency
        : selectedMinistry;

      if (data.session) {
        try {
          await cloudDatabaseService.upsertProfile({
            user_id: user.id,
            full_name: trimmedName,
            email: normalizedEmail,
            ministry: selectedMinistry,
            agency: fullOrgName,
            department: department || 'Administration',
            cadre: finalCadre,
            avatar_url: finalAvatarUrl
          });
        } catch (profileError) {
          console.info('Profile will be synchronized upon email confirmation:', profileError);
        }

        if (finalAvatarUrl !== metadataAvatarUrl) {
          try {
            await supabase.auth.updateUser({
              data: { avatar_url: finalAvatarUrl }
            });
          } catch (updateErr) {
            console.info('Auth metadata update notice:', updateErr);
          }
        }

        setCompetitionMode('inter_team');
        loginWithDomain(normalizedEmail, trimmedName, fullOrgName, finalCadre, department || 'Administration', finalAvatarUrl, user.id);
        return;
      }

      // Advance to Verification Pending Screen
      setRegStep('verification_pending');
    } catch (err: any) {
      setSignUpError(err.message || 'Registration failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // REAL SUPABASE RESEND VERIFICATION EMAIL
  const handleResendLink = async (overrideEmail?: string) => {
    const targetEmail = (overrideEmail || email).trim().toLowerCase();
    if (!targetEmail) return;
    setIsResending(true);
    setVerificationMessage(null);
    setVerificationError(null);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo: getAuthRedirectUrl()
        }
      });

      if (error) {
        setVerificationError(formatEmailDispatchError(error.message, 'resend'));
      } else {
        setVerificationMessage(`Verification link dispatched to ${targetEmail}. Please check both your Inbox and Spam/Junk folder.`);
      }
    } catch (e: any) {
      setVerificationError(e?.message || 'Failed to resend email. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  // REAL SUPABASE SIGN IN SUBMIT
  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError(null);

    if (!signInEmail || !signInPassword) {
      setSignInError('Please enter your email address and password.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Authenticate with Supabase Auth
      const normalizedSignInEmail = signInEmail.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedSignInEmail,
        password: signInPassword
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setSignInError('Your email address has not been verified yet. Please check your inbox and click the verification link.');
        } else {
          setSignInError(error.message);
        }
        setIsSubmitting(false);
        return;
      }

      const user = data.user;
      if (user) {
        // 2. Fetch or create Profile in public.profiles database table
        let profile = await cloudDatabaseService.fetchProfileByUserId(user.id);

        const meta = user.user_metadata || {};
        const finalName = profile?.full_name || meta.full_name || user.email?.split('@')[0] || 'Civil Servant';
        const finalMda = profile?.agency || profile?.ministry || meta.agency || meta.ministry || 'Federal Civil Service';
        const finalCadre = (profile?.cadre || meta.cadre as CadreRank) || 'Senior Executive Officer (GL 10)';
        const finalDept = profile?.department || meta.department || 'Administration';
        const finalAvatar = profile?.avatar_url || meta.avatar_url || CURATED_AVATARS[0].url;

        // Ensure profile exists in DB now that user is authenticated
        if (!profile) {
          try {
            await cloudDatabaseService.upsertProfile({
              user_id: user.id,
              full_name: finalName,
              email: user.email || signInEmail,
              ministry: meta.ministry || finalMda,
              agency: finalMda,
              department: finalDept,
              cadre: finalCadre,
              avatar_url: finalAvatar
            });
          } catch (profileError) {
            console.warn('Could not create profile after sign-in:', profileError);
          }
        }

        setCompetitionMode('inter_team');
        loginWithDomain(user.email || signInEmail, finalName, finalMda, finalCadre, finalDept, finalAvatar, user.id);
      }
    } catch (err: any) {
      setSignInError(err.message || 'Authentication error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoSignIn = () => {
    setCompetitionMode('inter_team');
    loginWithDomain(
      'rufai.abubakar@nacetem.gov.ng', 
      'Abubakar Rufai', 
      'National Centre for Technology Management (NACETEM)', 
      'Assistant Director (GL 15)', 
      'Planning, Programming and Linkages',
      CURATED_AVATARS[0].url,
      '7558f96c-c978-44b4-874b-124ea47dadb6'
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
        
        {/* Left Branding Banner */}
        <div className="md:col-span-5 bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 p-8 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="space-y-6 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-300 shadow-inner">
              <ShieldCheck className="w-7 h-7" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-400/30 text-emerald-300 text-xs font-bold mb-3">
                <Sparkles className="w-3.5 h-3.5" /> Federal Civil Service Auth Portal
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight">NACETEM Gamification App</h1>
              <p className="text-sm text-emerald-100 mt-2 leading-relaxed">
                Public Service Rules (PSR) Federal Ministries &amp; Agencies Multi-Device Engine.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-emerald-600/40 text-xs text-emerald-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Realtime Cross-Device Matchmaking</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Central Cloud Database</span>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Global Multi-Location Competition Engine</span>
              </div>
            </div>
          </div>

          <div className="pt-6 relative z-10">
            <button
              onClick={handleDemoSignIn}
              className="w-full bg-white/15 hover:bg-white/25 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all border border-white/20 flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4 text-emerald-300" />
              <span>Practice demo (remote contests require your own account)</span>
            </button>
          </div>
        </div>

        {/* Right Form - Global Standard Auth Portal */}
        <div className="md:col-span-7 p-6 sm:p-8 space-y-6">
          
          {/* TAB HEADERS: SIGN UP vs SIGN IN */}
          <div className="flex bg-slate-100 p-1.5 rounded-2xl text-xs font-bold text-slate-600">
            <button
              type="button"
              onClick={() => {
                setAuthTab('signup');
                setRegStep('form');
                setSignUpError(null);
                setSignInError(null);
              }}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-2 ${
                authTab === 'signup' 
                  ? 'bg-emerald-600 text-white shadow-md font-extrabold' 
                  : 'hover:text-slate-900 text-slate-600'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Account (Sign Up)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('signin');
                setRegStep('form');
                setSignUpError(null);
                setSignInError(null);
              }}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-2 ${
                authTab === 'signin' 
                  ? 'bg-emerald-600 text-white shadow-md font-extrabold' 
                  : 'hover:text-slate-900 text-slate-600'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Existing Officer (Sign In)</span>
            </button>
          </div>

          {/* ========================================================================= */}
          {/* SIGN UP FLOW */}
          {/* ========================================================================= */}
          {authTab === 'signup' && (
            <>
              {regStep === 'form' && (
                <form onSubmit={handleSignUpSubmit} className="space-y-4 animate-fadeIn">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Officer Registration</h2>
                    <p className="text-xs text-slate-500 mt-1">Fill in your profile details. Registration dispatches an official activation email link.</p>
                  </div>

                  {signUpError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold p-3 rounded-xl space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                        <span>{signUpError}</span>
                      </div>
                      {duplicateAccountEmail && (
                        <div className="flex flex-wrap gap-2 pl-6 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRegStep('verification_pending');
                              void handleResendLink(duplicateAccountEmail);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                          >
                            Resend Verification Email
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('signin');
                              setSignInEmail(duplicateAccountEmail);
                              setSignUpError(null);
                              setDuplicateAccountEmail(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-bold transition-colors"
                          >
                            Go to Sign In
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* FULL NAME */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name &amp; Title</label>
                    <div className="relative">
                      <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Dr. Abubakar Rufai"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                      />
                    </div>
                  </div>

                  {/* EMAIL & PASSWORD */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email Address</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="officer@agency.gov.ng"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Account Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type={showSignUpPassword ? "text" : "password"}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 transition-colors"
                          title={showSignUpPassword ? "Hide Password" : "Show Password"}
                        >
                          {showSignUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* PROFILE PHOTO & AVATAR SELECTION */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                    <label className="block text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-emerald-600" />
                        <span>Profile Photo &amp; Illustrated Avatars</span>
                      </span>
                    </label>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {/* Active Photo Preview */}
                      <div className="relative shrink-0">
                        <img
                          src={customPhotoPreview || selectedAvatarUrl}
                          alt="Selected Profile"
                          className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500 shadow-md"
                        />
                      </div>

                      <div className="flex-1 space-y-2 text-center sm:text-left w-full">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold cursor-pointer transition-all">
                          <Camera className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Upload Photo from Computer</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                        <p className="text-[10px] text-slate-400">Photos save to Supabase Storage bucket.</p>
                      </div>
                    </div>

                    {/* Curated Avatars */}
                    <div className="pt-2 border-t border-slate-200">
                      <span className="block text-[11px] font-semibold text-slate-600 mb-2">Choose an Avatar :</span>
                      <div className="grid grid-cols-6 gap-2">
                        {CURATED_AVATARS.map((av) => (
                          <button
                            key={av.id}
                            type="button"
                            aria-label={`Choose ${av.title} avatar`}
                            title={av.title}
                            onClick={() => {
                              setSelectedAvatarUrl(av.url);
                              setCustomPhotoPreview(null);
                              setCustomPhotoFile(null);
                            }}
                            className={`relative rounded-xl overflow-hidden border-2 transition-all p-0.5 ${
                              selectedAvatarUrl === av.url && !customPhotoPreview
                                ? 'border-emerald-600 ring-2 ring-emerald-500/30 scale-105'
                                : 'border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <img src={av.url} alt="" className="w-full h-10 object-cover rounded-lg" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* MINISTRY & AGENCY DROPDOWNS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Parent Federal Ministry</label>
                      <select
                        value={selectedMinistry}
                        onChange={(e) => handleMinistryChange(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                      >
                        {FEDERAL_MINISTRIES_AND_AGENCIES.map(m => (
                          <option key={m.ministry} value={m.ministry}>{m.ministry}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Agency / Bureau</label>
                      <select
                        value={selectedAgency}
                        onChange={(e) => setSelectedAgency(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                      >
                        {availableAgencies.map(ag => (
                          <option key={ag} value={ag}>{ag}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* DEPARTMENT & CADRE */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Department / Division</label>
                      <input
                        type="text"
                        required
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="e.g. Planning, Programming & Linkages"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Official Cadre / Rank</label>
                      <select
                        value={selectedCadreOption}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedCadreOption(val);
                          if (val !== 'OTHER') {
                            setSelectedCadre(val);
                          } else {
                            setSelectedCadre(customCadreInput.trim() || 'Officer');
                          }
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                      >
                        <option value="Permanent Secretary">Permanent Secretary</option>
                        <option value="Director (GL 17)">Director (GL 17)</option>
                        <option value="Deputy Director (GL 16)">Deputy Director (GL 16)</option>
                        <option value="Assistant Director (GL 15)">Assistant Director (GL 15)</option>
                        <option value="Chief Administrative Officer (GL 14)">Chief Administrative Officer (GL 14)</option>
                        <option value="Principal Officer (GL 12)">Principal Officer (GL 12)</option>
                        <option value="Senior Executive Officer (GL 10)">Senior Executive Officer (GL 10)</option>
                        <option value="Higher Executive Officer (GL 08)">Higher Executive Officer (GL 08)</option>
                        <option value="Executive Officer (GL 07)">Executive Officer (GL 07)</option>
                        <option value="OTHER">✍️ Other / Type Custom Cadre or Rank...</option>
                      </select>

                      {selectedCadreOption === 'OTHER' && (
                        <div className="mt-2 animate-fadeIn">
                          <input
                            type="text"
                            required
                            value={customCadreInput}
                            onChange={(e) => {
                              const typed = e.target.value;
                              setCustomCadreInput(typed);
                              setSelectedCadre(typed);
                            }}
                            placeholder="Type your official cadre / rank (e.g. Scientific Officer I)"
                            className="w-full bg-emerald-50/60 border border-emerald-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 border border-emerald-500 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Register Account &amp; Send Confirmation Email</span>
                  </button>
                </form>
              )}

              {/* VERIFICATION PENDING SCREEN (REAL SUPABASE AUTH EMAIL DISPATCH) */}
              {regStep === 'verification_pending' && (
                <div className="space-y-6 animate-fadeIn text-center py-4">
                  <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner border border-emerald-200">
                    <Mail className="w-8 h-8" />
                  </div>

                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" /> SUPABASE AUTH EMAIL DISPATCHED
                    </span>
                    <h2 className="text-2xl font-black text-slate-900 mt-1">Verification Link Sent to Email</h2>
                    <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                      We have dispatched an official Supabase confirmation link to your email inbox:
                    </p>
                    <div className="bg-slate-100 text-emerald-800 font-mono font-bold text-xs px-4 py-2 rounded-xl border border-slate-200 inline-block shadow-sm">
                      {email}
                    </div>
                  </div>

                  {verificationError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold p-3 rounded-xl text-left flex items-start gap-2 max-w-md mx-auto">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                      <span>{verificationError}</span>
                    </div>
                  )}

                  {verificationMessage && (
                    <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold p-3 rounded-xl text-center flex items-center justify-center gap-1.5 max-w-md mx-auto">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{verificationMessage}</span>
                    </div>
                  )}

                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-3xl space-y-4 max-w-md mx-auto text-left shadow-sm">
                    <div className="space-y-2">
                      <span className="block text-xs font-bold text-slate-700">Next Step: Email Confirmation</span>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Open your email provider (Gmail, Yahoo, etc.), find the email from Supabase Auth, and click the confirmation link to activate your account.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('signin');
                          setRegStep('form');
                          setSignInEmail(email);
                        }}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 border border-emerald-500 mt-2"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>After Confirming Email: Click Here to Sign In</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-200">
                      <span className="text-slate-500">Didn't receive verification email?</span>
                      <button
                        type="button"
                        onClick={() => void handleResendLink()}
                        disabled={isResending}
                        className="text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 transition-all disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                        <span>Resend Email Link</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* VERIFIED SUCCESS CONGRATULATIONS SCREEN */}
              {regStep === 'verified_success' && (
                <div className="space-y-6 animate-fadeIn text-center py-8">
                  <div className="w-20 h-20 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-2xl animate-bounce border-4 border-emerald-400">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  <div className="space-y-2">
                    <span className="px-3.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase tracking-wider border border-emerald-300">
                      🎉 REGISTRATION COMPLETE &amp; VERIFIED
                    </span>
                    <h2 className="text-3xl font-black text-slate-900 mt-2">Congratulations! Account Verified</h2>
                    <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                      Your official civil servant officer profile has been verified and registered in the Cloud Database.
                    </p>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('signin');
                        setRegStep('form');
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-8 py-3.5 rounded-2xl text-xs shadow-lg transition-all border border-emerald-500"
                    >
                      <span>Proceed to Sign In &amp; Dashboard →</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ========================================================================= */}
          {/* SIGN IN FLOW */}
          {/* ========================================================================= */}
          {authTab === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="space-y-4 animate-fadeIn">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Registered Officer Sign In</h2>
                <p className="text-xs text-slate-500 mt-1">Enter your registered email address and password to authenticate via Supabase Auth.</p>
              </div>

              {signInError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{signInError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="officer@agency.gov.ng"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('forgot_password');
                      setResetEmail(signInEmail);
                      setResetError(null);
                      setResetMessage(null);
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type={showSignInPassword ? "text" : "password"}
                    required
                    value={signInPassword}
                    onChange={(e) => {
                      setSignInPassword(e.target.value);
                      if (signInError) setSignInError(null);
                    }}
                    placeholder="••••••••••••"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                    title={showSignInPassword ? "Hide Password" : "Show Password"}
                  >
                    {showSignInPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Authenticating officer...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In to Platform</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* ========================================================================= */}
          {/* FORGOT PASSWORD FLOW */}
          {/* ========================================================================= */}
          {authTab === 'forgot_password' && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4 animate-fadeIn">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Password Reset Assistance</h2>
                <p className="text-xs text-slate-500 mt-1">Enter your registered official email address to receive password reset instructions.</p>
              </div>

              {resetError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetMessage && (
                <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold p-3.5 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{resetMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Official Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    placeholder="officer@agency.gov.ng"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Dispatching reset email...</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    <span>Send Password Reset Instructions</span>
                  </>
                )}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setResetError(null);
                    setResetMessage(null);
                  }}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
                >
                  ← Return to Sign In
                </button>
              </div>
            </form>
          )}

          {/* ========================================================================= */}
          {/* RESET NEW PASSWORD FLOW (VIA EMAIL LINK) */}
          {/* ========================================================================= */}
          {authTab === 'reset_password' && (
            <form onSubmit={handleUpdatePasswordSubmit} className="space-y-4 animate-fadeIn">
              <div>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-300 inline-block mb-2">
                  🔒 VERIFIED SECURITY RECOVERY LINK
                </span>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Create New Password</h2>
                <p className="text-xs text-slate-500 mt-1">Please specify a new password for your civil servant account.</p>
              </div>

              {resetError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetMessage && (
                <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold p-3.5 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{resetMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type={showNewPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    placeholder="At least 6 characters"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => {
                      setConfirmNewPassword(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    placeholder="Repeat new password"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Updating password...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save New Password &amp; Sign In</span>
                  </>
                )}
              </button>
            </form>
          )}

        </div>

      </div>
    </div>
  );
};
