const getApiBaseUrl = () => {
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  if (typeof window !== 'undefined' && window.location.origin.includes('vercel.app')) {
    return `${window.location.origin}/api`;
  }
  return 'http://localhost:5002/api';
};

export async function bootstrapClerkProfile(token, payload = {}) {
  if (!token) {
    throw new Error('Clerk session token is required');
  }

  const response = await fetch(`${getApiBaseUrl()}/auth/clerk-bootstrap`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to create Portbox profile');
  }
  return data.data;
}
