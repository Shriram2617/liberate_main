import React, { useState } from 'react'
import { ArrowLeft, Mail, Lock, Eye, EyeOff, UserPlus, LogIn, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

interface AuthScreenProps {
  language: string
  onBack: () => void
}

const translations = {
  en: {
    title: 'Sign In Required',
    subtitle: 'Create an account or sign in to upload FIR documents and save your case',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    email: 'Email Address',
    password: 'Password',
    signInBtn: 'Sign In',
    signUpBtn: 'Create Account',
    backToHome: 'Back to Home',
    error: 'An error occurred',
    signingIn: 'Signing in...',
    signingUp: 'Creating account...',
    accountCreated: 'Account created. You are now signed in.',
    emailPlaceholder: 'Enter your email address',
    passwordPlaceholder: 'Enter your password',
    noAccount: "Don't have an account?",
    haveAccount: 'Already have an account?',
    privacyNote: 'Your email and password are used only to protect your case data. We do not share your information.',
  },
  hi: {
    title: 'साइन इन आवश्यक',
    subtitle: 'FIR दस्तावेज अपलोड करने और अपना केस सहेजने के लिए खाता बनाएं या साइन इन करें',
    signIn: 'साइन इन',
    signUp: 'साइन अप',
    email: 'ईमेल पता',
    password: 'पासवर्ड',
    signInBtn: 'साइन इन',
    signUpBtn: 'खाता बनाएं',
    backToHome: 'होम पर वापस जाएं',
    error: 'एक त्रुटि हुई',
    signingIn: 'साइन इन हो रहा है...',
    signingUp: 'खाता बनाया जा रहा है...',
    accountCreated: 'खाता बनाया गया। आप अब साइन इन हैं।',
    emailPlaceholder: 'अपना ईमेल पता दर्ज करें',
    passwordPlaceholder: 'अपना पासवर्ड दर्ज करें',
    noAccount: 'खाता नहीं है?',
    haveAccount: 'पहले से खाता है?',
    privacyNote: 'आपका ईमेल और पासवर्ड केवल आपके केस डेटा की सुरक्षा के लिए उपयोग होता है। हम आपकी जानकारी साझा नहीं करते।',
  },
  ta: {
    title: 'உள்நுழைவு தேவை',
    subtitle: 'FIR ஆவணங்களைப் பதிவேற்றி உங்கள் வழக்கைச் சேமிக்க கணக்கை உருவாக்கவும் அல்லது உள்நுழையவும்',
    signIn: 'உள்நுழைய',
    signUp: 'கணக்கை உருவாக்கு',
    email: 'மின்னஞ்சல் முகவரி',
    password: 'கடவுச்சொல்',
    signInBtn: 'உள்நுழைய',
    signUpBtn: 'கணக்கை உருவாக்கு',
    backToHome: 'வீட்டிற்கு திரும்பு',
    error: 'பிழை ஏற்பட்டது',
    signingIn: 'உள்நுழைகிறது...',
    signingUp: 'கணக்கை உருவாக்குகிறது...',
    accountCreated: 'கணக்கு உருவாக்கப்பட்டது. நீங்கள் இப்போது உள்நுழைந்துள்ளீர்கள்.',
    emailPlaceholder: 'உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடுங்கள்',
    passwordPlaceholder: 'உங்கள் கடவுச்சொல்லை உள்ளிடுங்கள்',
    noAccount: 'கணக்கு இல்லையா?',
    haveAccount: 'ஏற்கனவே கணக்கு உள்ளதா?',
    privacyNote: 'உங்கள் மின்னஞ்சல் மற்றும் கடவுச்சொல் உங்கள் வழக்கு தரவைப் பாதுகாக்க மட்டுமே பயன்படுத்தப்படுகிறது.',
  },
}

const AuthScreen: React.FC<AuthScreenProps> = ({ language, onBack }) => {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const t = translations[language as keyof typeof translations] || translations.en

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      setIsLoading(false)
      return
    }

    if (mode === 'signup') {
      const { error } = await signUp(email, password)
      if (error) {
        setError(error)
      }
    } else {
      const { error } = await signIn(email, password)
      if (error) {
        setError(error)
      }
    }

    setIsLoading(false)
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 flex items-center justify-center">
      <div className="max-w-md w-full mx-auto px-4">
        <div className="flex items-center mb-8">
          <button
            onClick={onBack}
            className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t.backToHome}</span>
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-8">
          <div className="text-center mb-8">
            <div className="bg-red-600 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
              <Mail className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">{t.title}</h1>
            <p className="text-gray-600 text-sm">{t.subtitle}</p>
          </div>

          {/* Mode toggle */}
          <div className="flex gap-2 mb-6 bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => { setMode('signin'); setError('') }}
              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors flex items-center justify-center space-x-2 ${
                mode === 'signin' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>{t.signIn}</span>
            </button>
            <button
              onClick={() => { setMode('signup'); setError('') }}
              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors flex items-center justify-center space-x-2 ${
                mode === 'signup' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.signUp}</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{t.email}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600 focus:border-transparent"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{t.password}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  className="w-full pl-10 pr-12 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600 focus:border-transparent"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 p-3 rounded-lg flex items-start space-x-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading
                ? mode === 'signin' ? t.signingIn : t.signingUp
                : mode === 'signin' ? t.signInBtn : t.signUpBtn}
            </button>
          </form>

          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs text-blue-800">{t.privacyNote}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthScreen
