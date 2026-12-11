const API_BASE = '/api';
async function request(path, options={}) {
  const response = await fetch(`${API_BASE}${path}`, { credentials:'include', ...options, headers:{ ...(options.body ? {'Content-Type':'application/json'} : {}), ...(options.headers||{}) } });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const signup = (payload) => request('/auth/signup',{method:'POST',body:JSON.stringify(payload)});
export const login = (identifier,password) => request('/auth/login',{method:'POST',body:JSON.stringify({identifier,password})});
export const customerLogin = (inviteCode, fullName = '') =>
  request('/auth/customer-login', {
    method: 'POST',
    body: JSON.stringify({ inviteCode, fullName })
  });
export const getCurrentUser = () => request('/auth/me');
export const logout = () => request('/auth/logout',{method:'POST'});
export async function getDBHealth(){try{return await request('/health')}catch{return {status:'offline',database:{isConnected:false,state:'offline'}}}}
export const getShopsFromDB = () => request('/shops');
export const createShopInDB = (name) => request('/shops',{method:'POST',body:JSON.stringify({name})});
export const updateShopInDB = (id, name) => request(`/shops/${id}`,{method:'PUT',body:JSON.stringify({name})});
export const deleteShopFromDB = (id) => request(`/shops/${id}`,{method:'DELETE'});
export const addTransactionToDB = (shopId,transaction) => request(`/shops/${shopId}/transactions`,{method:'POST',body:JSON.stringify(transaction)});
export const updateTransactionInDB = (shopId,txnId,transaction) => request(`/shops/${shopId}/transactions/${txnId}`,{method:'PUT',body:JSON.stringify(transaction)});
export const assignTransactionCustomerAPI = (shopId,txnId,customerId) => request(`/shops/${shopId}/transactions/${txnId}/customer`,{method:'PATCH',body:JSON.stringify({customerId})});
export const deleteTransactionFromDB = (shopId,txnId) => request(`/shops/${shopId}/transactions/${txnId}`,{method:'DELETE'});

export const updatePreferencesAPI = (preferences) => request('/auth/preferences',{method:'PUT',body:JSON.stringify(preferences)});

export const createInvitation = (shopId, customerId = null) =>
  request('/merchant/invitations', {
    method: 'POST',
    body: JSON.stringify({ shopId, customerId })
  });
export const getCustomerDashboard = () => request('/customer/dashboard');

export const getShopCustomers = (shopId) => request(`/shops/${shopId}/customers`);

export const scanReceiptAPI = (image, mimeType) =>
  request('/receipts/scan', {
    method: 'POST',
    body: JSON.stringify({ image, mimeType })
  });
