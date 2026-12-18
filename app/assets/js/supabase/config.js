/* ==========================================================================
   VERDE OS — SUPABASE CONFIGURATION
   ========================================================================== */

(function () {
  'use strict';

  window.VERDE_SUPABASE_CONFIG = {
    url: 'https://jsabkdspqhfuaievmwie.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
  };

  // Helper to test if config is populated
  window.isSupabaseConfigured = function () {
    return (
      window.VERDE_SUPABASE_CONFIG &&
      window.VERDE_SUPABASE_CONFIG.url &&
      !window.VERDE_SUPABASE_CONFIG.url.includes('YOUR_SUPABASE_URL') &&
      window.VERDE_SUPABASE_CONFIG.anonKey &&
      !window.VERDE_SUPABASE_CONFIG.anonKey.includes('YOUR_SUPABASE_ANON_KEY')
    );
  };
})();
