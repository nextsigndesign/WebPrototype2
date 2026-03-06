/*
  main.js – NextSign Design Pro
  
  PURPOSE: Enhanced production SPA with improved interactivity and features
  IMPROVEMENTS: Better error handling, animations, accessibility, form validation
*/

const API_CONTACT_ENDPOINT = window.__API_CONTACT_ENDPOINT__ || '/api/contact';
const ANALYTICS_ID = window.__ANALYTICS_ID__ || null;
const SENTRY_DSN = window.__SENTRY_DSN__ || null;

window.__NEXTSIGN_FLAGS = { ctaVariant: 'A' };
window.__NEXTSIGN_TESTS = {};

// Utility functions
function sanitizeHTML(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function reportError(error, context = {}) {
  console.error('[NextSign] Error:', error, context);
  fetch('/api/report-error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: error.message,
      stack: error.stack,
      context,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
    }),
  }).catch(() => {});
}

// Analytics
function initAnalytics() {
  if (!ANALYTICS_ID) return;

  if (ANALYTICS_ID.startsWith('UA-') || ANALYTICS_ID.startsWith('G-')) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
    document.head.appendChild(script);
    
    window.dataLayer = window.dataLayer || [];
    window.gtag = function() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ANALYTICS_ID, { 'anonymize_ip': true });
  }
  
  console.log('[NextSign] Analytics initialized');
}

// Cookie consent
function initCookieConsent() {
  const banner = document.getElementById('cookie-banner');
  const acceptBtn = document.getElementById('cookie-accept');
  const declineBtn = document.getElementById('cookie-decline');
  const consentKey = 'nextsign_consent';
  
  const stored = localStorage.getItem(consentKey);
  
  if (!stored) {
    setTimeout(() => {
      banner.setAttribute('aria-hidden', 'false');
    }, 1500);
  } else if (stored === 'accepted') {
    initAnalytics();
  }
  
  acceptBtn.addEventListener('click', () => {
    localStorage.setItem(consentKey, 'accepted');
    banner.setAttribute('aria-hidden', 'true');
    initAnalytics();
  });
  
  declineBtn.addEventListener('click', () => {
    localStorage.setItem(consentKey, 'declined');
    banner.setAttribute('aria-hidden', 'true');
  });
}

// Mobile Menu
class MobileMenu {
  constructor() {
    this.toggle = document.querySelector('.menu-toggle');
    this.nav = document.getElementById('nav-menu');
    this.isOpen = false;
    
    if (!this.toggle || !this.nav) return;
    
    this.toggle.addEventListener('click', () => this.toggleMenu());
    this.nav.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeMenu();
    });
    document.addEventListener('click', (e) => {
      if (!this.nav.contains(e.target) && !this.toggle.contains(e.target) && this.isOpen) {
        this.closeMenu();
      }
    });
  }
  
  toggleMenu() {
    this.isOpen ? this.closeMenu() : this.openMenu();
  }
  
  openMenu() {
    this.isOpen = true;
    this.toggle.setAttribute('aria-expanded', 'true');
    this.nav.classList.add('active');
  }
  
  closeMenu() {
    this.isOpen = false;
    this.toggle.setAttribute('aria-expanded', 'false');
    this.nav.classList.remove('active');
  }
}

// Smooth Scroll
class SmoothScroll {
  constructor() {
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      
      e.preventDefault();
      
      const menu = document.getElementById('nav-menu');
      if (menu && menu.classList.contains('active')) {
        document.querySelector('.menu-toggle').click();
      }
      
      target.scrollIntoView({ behavior: 'smooth' });
    });
  }
}

// Observers
class ObserverController {
  constructor() {
    this.initStaggerAnimations();
  }
  
  initStaggerAnimations() {
    if (!('IntersectionObserver' in window)) return;
    
    const staggerObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const items = entry.target.querySelectorAll('.animate-stagger');
          items.forEach((item, index) => {
            item.style.setProperty('--index', index);
            item.style.opacity = '0';
            item.style.animation = 'staggerIn 0.8s ease-out forwards';
            item.style.animationDelay = `calc(${index} * 0.1s)`;
          });
          staggerObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    
    document.querySelectorAll('.services-grid, .portfolio-grid, .timeline, .contact-grid').forEach((el) => {
      staggerObserver.observe(el);
    });
  }
}

// Contact Form
class ContactForm {
  constructor() {
    this.form = document.getElementById('contact-form');
    this.feedback = this.form?.querySelector('.form-feedback');
    
    if (!this.form) return;
    
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    window.__NEXTSIGN_TESTS.submitForm = (data) => this.submit(data);
  }
  
  async handleSubmit(e) {
    e.preventDefault();
    
    if (!this.validate()) return;
    
    const formData = new FormData(this.form);
    const honeypot = formData.get('website_url');
    
    if (honeypot && honeypot.trim() !== '') {
      this.showFeedback('Terima kasih! Pesan Anda akan kami review.', 'success');
      this.form.reset();
      return;
    }
    
    const data = {
      name: formData.get('fullname'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      company: formData.get('company'),
      message: formData.get('message'),
    };
    
    await this.submit(data);
  }
  
  async submit(data) {
    const submitBtn = this.form.querySelector('[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mengirim...';
    
    try {
      const response = await Promise.race([
        fetch(API_CONTACT_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 15000)),
      ]);
      
      if (!response.ok) throw new Error('Network response was not ok');
      
      const result = await response.json();
      if (result.error) throw new Error(result.error);
      
      this.showFeedback('✓ Pesan Anda telah terkirim! Kami akan segera menghubungi Anda.', 'success');
      this.form.reset();
      
      if (window.gtag) {
        window.gtag('event', 'contact_form_submitted');
      }
    } catch (error) {
      console.error('[NextSign] Form error:', error);
      this.showFeedback('✗ Gagal mengirim pesan. Silakan coba lagi.', 'error');
      reportError(error, { context: 'contact_form' });
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  }
  
  validate() {
    const fields = {
      fullname: 'Nama Lengkap',
      email: 'Email',
      message: 'Pesan',
    };
    
    for (const [field, label] of Object.entries(fields)) {
      const input = this.form[field];
      const value = input.value.trim();
      
      if (!value) {
        this.setFieldError(input, `${label} harus diisi`);
        return false;
      }
      
      if (field === 'email' && !this.isValidEmail(value)) {
        this.setFieldError(input, 'Format email tidak valid');
        return false;
      }
      
      this.clearFieldError(input);
    }
    
    if (!this.form.privacy.checked) {
      this.showFeedback('✗ Harap setujui kebijakan privasi', 'error');
      return false;
    }
    
    return true;
  }
  
  isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
  
  setFieldError(input, message) {
    const group = input.closest('.form-group');
    if (!group) return;
    
    group.classList.add('error');
    const error = group.querySelector('.form-error');
    if (error) error.textContent = message;
  }
  
  clearFieldError(input) {
    const group = input.closest('.form-group');
    if (!group) return;
    
    group.classList.remove('error');
    const error = group.querySelector('.form-error');
    if (error) error.textContent = '';
  }
  
  showFeedback(message, type) {
    if (!this.feedback) return;
    
    this.feedback.textContent = sanitizeHTML(message);
    this.feedback.className = `form-feedback ${type}`;
    this.feedback.style.animation = 'none';
    
    setTimeout(() => {
      this.feedback.style.animation = 'slideInCenter 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
    }, 10);
    
    setTimeout(() => {
      this.feedback.className = 'form-feedback';
    }, 6000);
  }
}

// Portfolio Modal
class PortfolioModal {
  constructor() {
    this.modal = document.getElementById('portfolio-modal');
    this.modalBody = document.getElementById('modal-body');
    
    if (!this.modal) return;
    
    document.querySelectorAll('.overlay-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const portfolioId = e.currentTarget.dataset.portfolioId;
        this.open(portfolioId);
      });
    });
    
    document.querySelector('.modal-close')?.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal.hasAttribute('open')) this.close();
    });
    
    window.__NEXTSIGN_TESTS.openModal = (id) => this.open(id);
  }
  
  open(id) {
    const items = {
      0: {
        title: 'Toko Online XYZ',
        description: 'Platform e-commerce dengan checkout cepat',
        details: 'Kami mengembangkan platform e-commerce yang sepenuhnya responsif dengan integrasi pembayaran, optimasi SEO, dan performa yang luar biasa cepat.',
        tech: ['React', 'Node.js', 'PostgreSQL', 'Stripe'],
      },
      1: {
        title: 'Aplikasi SaaS Analytics',
        description: 'Dashboard real-time dengan visualisasi data interaktif',
        details: 'Sistem analitik real-time yang powerful dengan visualisasi data interaktif menggunakan D3.js dan Firebase untuk skalabilitas maksimal.',
        tech: ['Vue.js', 'D3.js', 'Firebase', 'Tailwind CSS'],
      },
      2: {
        title: 'Website Korporat PT Maju Jaya',
        description: 'Website responsif dengan sistem CMS terintegrasi',
        details: 'Website korporat profesional dengan CMS terintegrasi untuk kemudahan manajemen konten dan SEO yang optimal untuk ranking di Google.',
        tech: ['Next.js', 'Netlify CMS', 'Tailwind CSS', 'GraphQL'],
      },
    };
    
    const item = items[id];
    if (!item) return;
    
    this.modalBody.innerHTML = `
      <h3>${sanitizeHTML(item.title)}</h3>
      <p>${sanitizeHTML(item.description)}</p>
      <p>${sanitizeHTML(item.details)}</p>
      <h4>Teknologi yang Digunakan</h4>
      <p>${item.tech.map(t => sanitizeHTML(t)).join(', ')}</p>
      <p style="margin-top: 20px; font-size: 14px; color: #BFC3C7;">
        Tertarik dengan hasil serupa? <a href="#kontak" style="cursor: pointer; color: #FFD166;">Hubungi kami untuk konsultasi gratis</a>.
      </p>
    `;
    
    this.modal.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    this.modal.querySelector('.modal-close')?.focus();
  }
  
  close() {
    this.modal.removeAttribute('open');
    document.body.style.overflow = '';
  }
}

// Testimonial Carousel
class TestimonialCarousel {
  constructor() {
    this.items = document.querySelectorAll('.testimonial-item');
    this.dots = document.querySelectorAll('.dot');
    this.prevBtn = document.querySelector('.carousel-btn.prev');
    this.nextBtn = document.querySelector('.carousel-btn.next');
    this.currentIndex = 0;
    
    if (this.items.length === 0) return;
    
    this.prevBtn?.addEventListener('click', () => this.prev());
    this.nextBtn?.addEventListener('click', () => this.next());
    
    this.dots.forEach((dot, index) => {
      dot.addEventListener('click', () => this.show(index));
    });
    
    setInterval(() => this.next(), 8000);
  }
  
  show(index) {
    this.items.forEach((item) => item.classList.remove('active'));
    this.dots.forEach((dot) => dot.classList.remove('active'));
    
    this.items[index].classList.add('active');
    this.dots[index].classList.add('active');
    this.currentIndex = index;
  }
  
  next() {
    const nextIndex = (this.currentIndex + 1) % this.items.length;
    this.show(nextIndex);
  }
  
  prev() {
    const prevIndex = (this.currentIndex - 1 + this.items.length) % this.items.length;
    this.show(prevIndex);
  }
}

// Initialize
function initialize() {
  console.log('[NextSign] Initializing...');
  
  new MobileMenu();
  new SmoothScroll();
  new ObserverController();
  new ContactForm();
  new PortfolioModal();
  new TestimonialCarousel();
  
  initCookieConsent();
  
  // Hide loader
  setTimeout(() => {
    const loader = document.getElementById('page-loader');
    if (loader) {
      loader.classList.remove('active');
    }
  }, 500);
  
  console.log('[NextSign] Ready');
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}