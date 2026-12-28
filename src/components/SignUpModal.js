import React, { useState } from 'react';
import { FaTimes, FaEnvelope, FaLock, FaEye, FaEyeSlash, FaUser, FaSpinner, FaPhone } from 'react-icons/fa';
import { useSignUp } from '@clerk/react';
import { bootstrapClerkProfile } from '../services/clerkProfile';

const SignUpModal = ({ isOpen, onClose, onSwitchToLogin }) => {
  const { signUp, errors, fetchStatus } = useSignUp();
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    userType: 'model'
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (error) setError('');
  };

  const clerkErrorMessage = (clerkError) => {
    if (!clerkError) return '';
    return clerkError.longMessage || clerkError.message || clerkError.errors?.[0]?.longMessage || clerkError.errors?.[0]?.message || '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!formData.firstName.trim() || !formData.lastName.trim()) {
        throw new Error('Please enter your first and last name');
      }
      if (!emailRegex.test(formData.email)) {
        throw new Error('Please enter a valid email address');
      }
      if (formData.password.length < 8) {
        throw new Error('Password must be at least 8 characters long');
      }
      if (formData.password !== formData.confirmPassword) {
        throw new Error('Passwords do not match');
      }
      if (!signUp) {
        throw new Error('Clerk is still loading. Please try again.');
      }

      const { error: signUpError } = await signUp.password({
        emailAddress: formData.email.trim(),
        password: formData.password,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        legalAccepted: true,
        unsafeMetadata: {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          phone: formData.phone.trim(),
          userType: formData.userType,
        },
      });

      if (signUpError) {
        throw new Error(clerkErrorMessage(signUpError) || 'Registration failed. Please try again.');
      }

      if (signUp.status !== 'complete') {
        const fieldError =
          errors?.fields?.emailAddress?.message ||
          errors?.fields?.password?.message ||
          errors?.fields?.firstName?.message ||
          errors?.fields?.lastName?.message;
        throw new Error(fieldError || 'Could not finish Clerk sign up. Please try again.');
      }

      const { error: finalizeError } = await signUp.finalize();
      if (finalizeError) {
        throw new Error(clerkErrorMessage(finalizeError) || 'Could not start the new session.');
      }

      const token = await window.Clerk?.session?.getToken?.();
      if (token) {
        await bootstrapClerkProfile(token, {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          phone: formData.phone.trim(),
          userType: formData.userType,
          email: formData.email.trim(),
        });
      }

      setSuccess('Account created. Your profile is ready.');
      setTimeout(() => {
        onClose();
        window.location.assign('/profile');
      }, 800);
    } catch (err) {
      const clerkMessage = clerkErrorMessage(err);
      let errorMessage = clerkMessage || err.message || 'Registration failed. Please try again.';
      const errorLower = errorMessage.toLowerCase();
      if (errorLower.includes('already') || errorLower.includes('taken')) {
        errorMessage = 'This email is already registered. Please sign in instead.';
      } else if (errorLower.includes('password')) {
        errorMessage = clerkMessage || err.message || 'Password must be at least 8 characters long.';
      }
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchToLogin = (e) => {
    e.preventDefault();
    if (onSwitchToLogin) {
      onSwitchToLogin();
    }
  };

  if (!isOpen) return null;

  const submitting = isLoading || fetchStatus === 'fetching';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <FaTimes />
        </button>

        <div className="text-wrapper text-align-center">
          <h2 className="section-title">Create Account</h2>
          <p className="text-color-grey text-width-medium">
            Join Model Link Portfolio and showcase your talent
          </p>
        </div>

        <div className="spacing-24"></div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="firstName">
              <FaUser size={16} style={{ marginRight: '8px' }} />
              First Name
            </label>
            <input
              type="text"
              id="firstName"
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              placeholder="Enter your first name"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="lastName">
              <FaUser size={16} style={{ marginRight: '8px' }} />
              Last Name
            </label>
            <input
              type="text"
              id="lastName"
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              placeholder="Enter your last name"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">
              <FaEnvelope size={16} style={{ marginRight: '8px' }} />
              Email Address
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="Enter your email"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="phone">
              <FaPhone size={16} style={{ marginRight: '8px' }} />
              Phone Number
            </label>
            <input
              type="tel"
              id="phone"
              name="phone"
              value={formData.phone}
              onChange={handleInputChange}
              placeholder="Enter your phone number"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">
              <FaLock size={16} style={{ marginRight: '8px' }} />
              Password
            </label>
            <div className="password-input-wrapper">
              <input
                type={showPassword ? "text" : "password"}
                id="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="At least 8 characters"
                minLength={8}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="confirmPassword">
              <FaLock size={16} style={{ marginRight: '8px' }} />
              Confirm Password
            </label>
            <div className="password-input-wrapper">
              <input
                type={showConfirmPassword ? "text" : "password"}
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleInputChange}
                placeholder="Confirm your password"
                minLength={8}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="userType">
              <FaUser size={16} style={{ marginRight: '8px' }} />
              I am a
            </label>
            <select
              id="userType"
              name="userType"
              value={formData.userType}
              onChange={handleInputChange}
              required
            >
              <option value="model">Model</option>
              <option value="photographer">Photographer</option>
              <option value="stylist">Wardrobe Stylist</option>
              <option value="makeup_artist">Makeup Artist</option>
              <option value="hair_stylist">Hair Stylist</option>
            </select>
          </div>

          <div id="clerk-captcha"></div>

          <div className="form-options">
            <label className="checkbox-wrapper">
              <input type="checkbox" required />
              <span className="checkmark"></span>
              I agree to the Terms of Service and Privacy Policy
            </label>
          </div>

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          {success && (
            <div className="success-message">
              {success}
            </div>
          )}

          <button
            type="submit"
            className="submit-button"
            disabled={submitting || Boolean(success)}
            style={success ? { backgroundColor: '#9ca3af', cursor: 'not-allowed' } : undefined}
          >
            {submitting ? (
              <>
                <FaSpinner className="spinner" />
                Creating Account...
              </>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <div className="spacing-24"></div>

        <div className="text-align-center">
          <p className="text-color-grey">
            Already have an account?{' '}
            <a href="#" className="signup-link" onClick={handleSwitchToLogin}>Sign in</a>
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignUpModal;
