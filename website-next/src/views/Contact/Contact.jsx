'use client';

import { useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import './Contact.css';
import { API_URL } from '../../utils/api';
import { FAQ } from '../../content/faq';
import SocialLinks, { hasSocial } from '../../components/SocialLinks/SocialLinks';
import { mapUrl, openingHours, restaurant, telLink } from '../../config/restaurant';

const Contact = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      const { data } = await axios.post(`${API_URL}/api/message/add`, { ...formData, type: 'contact' });
      if (data.success) setIsSubmitted(true);
      else setError(data.message);
    } catch {
      setError('Could not send. Please try again or call us.');
    }
    setSending(false);
  };

  if (isSubmitted) {
    return (
      <div className="contact-page">
        <div className="contact-success">
          <div className="success-icon">✓</div>
          <h2>Message Sent!</h2>
          <p>Thank you for reaching out, {formData.name}!</p>
          <p className="success-note">We'll get back to you as soon as we can.</p>
          <button 
            className="send-another-btn" 
            onClick={() => {
              setIsSubmitted(false);
              setFormData({ name: '', email: '', phone: '', subject: '', message: '' });
            }}
          >
            Send Another Message
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="contact-page">
      {/* Hero Section */}
      <div className="contact-hero">
        <div className="hero-content">
          <h1>Get in Touch</h1>
          <p>We'd love to hear from you. Send us a message and we'll respond as soon as possible.</p>
        </div>
      </div>

      {/* Contact Section */}
      <div className="contact-section">
        <div className="contact-container">
          {/* Contact Info */}
          <div className="contact-info">
            <h2>Contact Information</h2>
            <p className="info-subtitle">Reach out to us through any of these channels</p>

            <div className="info-cards">
              {restaurant.address.length > 0 && (
                <div className="info-card">
                  <div className="info-icon">📍</div>
                  <div className="info-content">
                    <h4>Our Location</h4>
                    {restaurant.address.map((line) => <p key={line}>{line}</p>)}
                  </div>
                </div>
              )}

              <div className="info-card">
                <div className="info-icon">📞</div>
                <div className="info-content">
                  <h4>Phone Number</h4>
                  <p><a href={telLink}>{restaurant.phone}</a></p>
                </div>
              </div>

              <div className="info-card">
                <div className="info-icon">✉️</div>
                <div className="info-content">
                  <h4>Email Address</h4>
                  <p><a href={`mailto:${restaurant.email}`}>{restaurant.email}</a></p>
                </div>
              </div>

              <div className="info-card">
                <div className="info-icon">🕐</div>
                <div className="info-content">
                  <h4>Working Hours</h4>
                  {openingHours().map((line) => <p key={line}>{line}</p>)}
                </div>
              </div>
            </div>

            {/* Social Links */}
            {hasSocial && (
              <div className="social-section">
                <h4>Follow Us</h4>
                <div className="social-links"><SocialLinks size={20} /></div>
              </div>
            )}
          </div>

          {/* Contact Form */}
          <div className="contact-form-container">
            <h3>Send us a Message</h3>
            <form onSubmit={handleSubmit} className="contact-form">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="name">Full Name *</label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="John Doe"
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="phone">Phone Number</label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="email">Email Address *</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="john@example.com"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="subject">Subject *</label>
                <select
                  id="subject"
                  name="subject"
                  value={formData.subject}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select a subject</option>
                  <option value="general">General Inquiry</option>
                  <option value="order">Order Related</option>
                  <option value="feedback">Feedback</option>
                  <option value="complaint">Complaint</option>
                  <option value="partnership">Partnership</option>
                  <option value="careers">Careers</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="message">Your Message *</label>
                <textarea
                  id="message"
                  name="message"
                  value={formData.message}
                  onChange={handleChange}
                  placeholder="Write your message here..."
                  rows="5"
                  required
                ></textarea>
              </div>

              {error && <p className="contact-error" role="alert">{error}</p>}
              <button type="submit" className="submit-btn" disabled={sending}>
                <span>{sending ? 'Sending…' : 'Send Message'}</span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Map Section */}
      {mapUrl && (
      <div className="map-section">
        <h2>Find Us Here</h2>
        <div className="map-container">
          <iframe
            src={mapUrl}
            width="100%"
            height="400"
            style={{ border: 0, borderRadius: '20px' }}
            allowFullScreen=""
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title="Restaurant Location"
          ></iframe>
        </div>
      </div>
      )}

      {/* FAQ Section */}
      <div className="faq-section">
        <h2>Frequently Asked Questions</h2>
        <div className="faq-grid">
          {FAQ.slice(0, 4).map(({ q, a }) => (
            <div key={q} className="faq-item">
              <h4>{q}</h4>
              <p>{a}</p>
            </div>
          ))}
        </div>
        <p style={{ marginTop: 24 }}><Link href="/faq" className="text-link">Read all questions</Link></p>
      </div>
    </div>
  );
};

export default Contact;

