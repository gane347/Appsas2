import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Dimensions, ImageBackground, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import GlobalStyles from '../assets/styles';
import { supabase } from '../components/supabase';


const LoginScreen = ({ navigation }: any) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [rememberUser, setRememberUser] = useState(false);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const rememberMe = await AsyncStorage.getItem('rememberUser');
        const storedSession = await AsyncStorage.getItem('session');

        if (storedSession) {
          try {
            const parsedSession = JSON.parse(storedSession);
            const { data, error } = await supabase.auth.setSession(parsedSession);
            if (error) console.log('Error restoring session:', error);
          } catch (parseError) {
            console.error('Error parsing session data:', parseError);
          }
        }
        if (rememberMe === 'true' && storedSession) {
          const parsedSession = JSON.parse(storedSession);

          const { data, error } = await supabase.auth.setSession(parsedSession);

          if (error) {
            console.log('Error restoring session:', error);
          } else if (data.session) {
            console.log('User session restored:', data.session.user);
            router.replace('/');
          }
        }
      } catch (error) {
        console.error('Error checking session:', error);
      }
    };

    checkSession();
  }, [navigation]);

  const handleLogin = async () => {
    setLoading(true);
    setErrorMessage('');

    try {
      let emailUsername = username;

      if (!emailUsername.includes('@')) {
        const { data, error } = await supabase
          .from('USER')
          .select('email')
          .eq('username', emailUsername)
          .single();
        console.log({ data, error });
        if (error || !data) {
          setErrorMessage('Invalid credentials');
          setLoading(false);
          return;
        }
        console.log(data.email);
        emailUsername = data?.email;
      }

      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: emailUsername,
        password: password,
      });

      if (authError) {
        setErrorMessage('Invalid credentials');
      } else {
        console.log('Login successful', authData);

        if (rememberUser) {
          await AsyncStorage.setItem('rememberUser', 'true');
          await AsyncStorage.setItem('session', JSON.stringify(authData.session));
        }
        router.replace('/');
      }
    } catch (error) {
      console.error('Error logging in:', error);
        setErrorMessage('Something went wrong');
    }

    setLoading(false);
  };

  const handleResetPassword = async () => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(username);
      if (error) {
        Alert.alert('Error', error.message || 'Something went wrong');
      } else {
        Alert.alert('Password reset', 'Check your email for reset instructions.');
      }
    } catch (error) {
      console.error('Error resetting password:', error);
    }
  };

  return (
    <View style={[{width: '100%', height: '100%'}, styles.background]}>
    <ImageBackground resizeMode="cover"
                     source={require('../assets/images/3835.jpg')}
                     style={styles.background}
                              >
    <View style={styles.loginContainer}>

      <Text style={styles.title}>Login</Text>
      <TextInput
        style={styles.input}
        placeholder="Username (Email)"
        placeholderTextColor={styles.placeholder.color}
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor={styles.placeholder.color}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      <TouchableOpacity
        style={styles.button}
        onPress={handleLogin}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Logging in...' : 'Log in'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => setRememberUser(!rememberUser)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 10,
        }}
      >
        <View
          style={{
            height: 20,
            width: 20,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: '#888',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 8,
            backgroundColor: rememberUser ? '#feb83d' : 'transparent',
          }}
        >
          {rememberUser && (
            <Icon name="check" size={14} color="white" />
          )}
        </View>
        <Text style={styles.rememberUserText}>Remember me</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={handleResetPassword}>
        <Text style={styles.forgotPassword}>Forgot Password?</Text>
      </TouchableOpacity>

      <View style={styles.loginContainer}>
        <Text style={styles.forgotPassword}>Don't have an account? </Text>
        <Text style={styles.linkText} onPress={() => navigation.replace('Registration')}>
          Sign Up
        </Text>
      </View>
    </View>
    </ImageBackground>
    </View>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  loginContainer: {
    ...GlobalStyles.container,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    margin: 'auto',
    marginTop: Dimensions.get('window').height * 0.1,
  },
  title: {
    ...GlobalStyles.title,
    color: 'black',
    fontSize: 36,
    textAlign: 'center',
    marginTop: Dimensions.get('window') * 0.3,
    fontWeight: 'bold',
  },
  input: {
    ...GlobalStyles.input,
    borderColor: GlobalStyles.colors.primary,
    backgroundColor: GlobalStyles.colors.secondary,
    marginBottom: 15,
    paddingHorizontal: 10,
    fontWeight: 'bold',
  },
  button: {
    ...GlobalStyles.button,
  },
  buttonText: {
    ...GlobalStyles.buttonText,
  },
  linkText: {
    ...GlobalStyles.linkText,
    fontSize: 14,
    color: GlobalStyles.colors.accent,
    textAlign: 'center',
    marginTop: 10,
  },
  forgotPassword: {
    marginTop: 10,
    fontSize: 14,
    color: GlobalStyles.colors.accent,
  },
  placeholder: {
    color: GlobalStyles.colors.mutedGray,
  },
  errorText: {
    color: 'red',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 5,
    fontWeight: 'bold',
  },
  rememberUserContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  checkbox: {
    alignSelf: 'center',
    width: 18,
    height: 18,
    borderRadius: 3,
    marginRight: 8,
  },
  rememberUserText: {
    color: GlobalStyles.colors.primary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  background: {
    flex: 1,
    width: '100%',
    height: '100%', // Ensure full height coverage
    justifyContent: 'center',
    alignItems: 'center', // Center content inside the background
  }
});
