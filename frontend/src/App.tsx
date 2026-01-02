import { useState } from 'react';
import { useMutation, useLazyQuery } from '@apollo/client';
import { gql } from '@apollo/client';
import './App.css';

const SIGNUP_MUTATION = gql`
  mutation Signup($email: String!, $password: String!, $name: String!, $role: String, $seatType: String) {
    signup(email: $email, password: $password, name: $name, role: $role, seatType: $seatType) {
      success
      user {
        id
        email
        name
      }
      backendUsed
    }
  }
`;

const LOGIN_MUTATION = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      success
      token
      user {
        id
        email
        name
      }
      role {
        id
        userId
        roleName
        description
      }
      seat {
        id
        userId
        seatType
        status
      }
      backendUsed
    }
  }
`;

const ME_QUERY = gql`
  query Me($token: String!) {
    me(token: $token) {
      id
      email
      name
    }
  }
`;

const LOGOUT_MUTATION = gql`
  mutation Logout($token: String!) {
    logout(token: $token) {
      success
      message
      backendUsed
    }
  }
`;

interface UserData {
  id: string;
  email: string;
  name: string;
  token: string;
  role?: {
    roleName: string;
    description: string;
  };
  seat?: {
    seatType: string;
    status: string;
  };
  backendUsed: string;
}

function App() {
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('login');
  const [userData, setUserData] = useState<UserData | null>(null);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup form
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupRole, setSignupRole] = useState('user');
  const [signupSeat, setSignupSeat] = useState('standard');

  const [login, { loading: loginLoading }] = useMutation(LOGIN_MUTATION);
  const [signup, { loading: signupLoading }] = useMutation(SIGNUP_MUTATION);
  const [logout] = useMutation(LOGOUT_MUTATION);
  const [getMe] = useLazyQuery(ME_QUERY);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await login({
        variables: { email: loginEmail, password: loginPassword },
      });

      if (data.login.success) {
        // Login now returns everything in one call: user, role, and seat
        setUserData({
          ...data.login.user,
          token: data.login.token,
          role: data.login.role,
          seat: data.login.seat,
          backendUsed: data.login.backendUsed,
        });
      }
    } catch (error: any) {
      alert(error.message);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await signup({
        variables: {
          email: signupEmail,
          password: signupPassword,
          name: signupName,
          role: signupRole,
          seatType: signupSeat,
        },
      });

      if (data.signup.success) {
        alert('Signup successful! You can now login.');
        setActiveTab('login');
        setLoginEmail(signupEmail);
      }
    } catch (error: any) {
      alert(error.message);
    }
  };

  const handleFetchMe = async () => {
    if (!userData?.token) {
      alert('No token available. Please login first.');
      return;
    }

    try {
      const { data } = await getMe({
        variables: { token: userData.token },
      });

      if (data.me) {
        alert(`Me Query Result:\nID: ${data.me.id}\nEmail: ${data.me.email}\nName: ${data.me.name}`);
      }
    } catch (error: any) {
      alert('Failed to fetch user data: ' + error.message);
    }
  };

  const handleLogout = async () => {
    if (!userData?.token) {
      // No token, just clear local state
      setUserData(null);
      setLoginEmail('');
      setLoginPassword('');
      return;
    }

    try {
      // Call logout API to invalidate session on server
      const { data } = await logout({
        variables: { token: userData.token },
      });

      if (data.logout.success) {
        console.log('Logout successful:', data.logout.message);
      }
    } catch (error: any) {
      console.error('Logout error:', error.message);
      // Continue with local logout even if API call fails
    } finally {
      // Clear local state regardless of API result
      setUserData(null);
      setLoginEmail('');
      setLoginPassword('');
    }
  };

  if (userData) {
    return (
      <div className="container">
        <div className="card">
          <div className="badge">{userData.backendUsed}</div>
          <h2>Welcome, {userData.name}!</h2>
          
          <div className="user-info">
            <div className="info-item">
              <label>Email:</label>
              <span>{userData.email}</span>
            </div>
            {userData.role && (
              <div className="info-item">
                <label>Role:</label>
                <span className="role-badge">{userData.role.roleName}</span>
              </div>
            )}
            {userData.seat && (
              <div className="info-item">
                <label>Seat:</label>
                <span className="seat-badge">{userData.seat.seatType} ({userData.seat.status})</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
            <button onClick={handleFetchMe} className="btn">
              Test 'Me' Query
            </button>
            <button onClick={handleLogout} className="btn btn-secondary">
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="card">
        <h1>Auth Migration System</h1>
        
        <div className="tabs">
          <button
            className={`tab ${activeTab === 'login' ? 'active' : ''}`}
            onClick={() => setActiveTab('login')}
          >
            Login
          </button>
          <button
            className={`tab ${activeTab === 'signup' ? 'active' : ''}`}
            onClick={() => setActiveTab('signup')}
          >
            Signup
          </button>
        </div>

        {activeTab === 'login' ? (
          <form onSubmit={handleLogin} className="form">
            <div className="form-group">
              <label>Email</label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="user1@test.com"
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="password123"
                required
              />
            </div>
            <button type="submit" className="btn" disabled={loginLoading}>
              {loginLoading ? 'Logging in...' : 'Login'}
            </button>
            <p className="hint">Try: user1@test.com / password123</p>
          </form>
        ) : (
          <form onSubmit={handleSignup} className="form">
            <div className="form-group">
              <label>Name</label>
              <input
                type="text"
                value={signupName}
                onChange={(e) => setSignupName(e.target.value)}
                placeholder="John Doe"
                required
              />
            </div>
            <div className="form-group">
              <label>Email</label>
              <input
                type="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="john@test.com"
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                placeholder="password"
                required
              />
            </div>
            <div className="form-group">
              <label>Role</label>
              <select value={signupRole} onChange={(e) => setSignupRole(e.target.value)}>
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="developer">Developer</option>
                <option value="user">User</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
            <div className="form-group">
              <label>Seat Type</label>
              <select value={signupSeat} onChange={(e) => setSignupSeat(e.target.value)}>
                <option value="premium">Premium</option>
                <option value="standard">Standard</option>
                <option value="basic">Basic</option>
                <option value="trial">Trial</option>
              </select>
            </div>
            <button type="submit" className="btn" disabled={signupLoading}>
              {signupLoading ? 'Signing up...' : 'Sign Up'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default App;
