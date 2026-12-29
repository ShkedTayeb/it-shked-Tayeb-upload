// Public settings for the ordering pages. No secret here: every call that
// touches an order carries the visitor's own session token.
window.ORDER_CONFIG = {
  api: "https://vnnmqemewjeoeiobqnqk.supabase.co/functions/v1/web-api",
  testMode: true,
};
