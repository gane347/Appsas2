import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { supabase } from '../components/supabase';
import { router } from 'expo-router';

const SettingsScreen = ({ navigation }: any) => {
  const [username, setUsername] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [steps, setSteps] = useState('');
  const [email, setEmail] = useState<string | null>(null);


  useEffect(() => {
    const fetchUserData = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      setEmail(user.email);

      const { data, error } = await supabase
        .from('USER')
        .select('username, name, weight, height, daily_steps')
        .eq('email', user.email)
        .single();

      if (error || !data) {
        console.log('Error fetching user:', error);
        return;
      }

      setUsername(data.username);
      setName(data.name || '');
      setWeight(data.weight?.toString() || '');
      setHeight(data.height?.toString() || '');
      setSteps(data.daily_steps?.toString() || '');
    };

    fetchUserData();
  }, []);

  const validateAndSave = async () => {
    const weightNum = parseFloat(weight);
    const heightNum = parseFloat(height);
    const stepsNum = parseFloat(steps);


    if (!name.trim()) {
      Alert.alert('Validation Error', 'Name cannot be empty.');
      return;
    }
    if (isNaN(heightNum) || heightNum < 50 || heightNum > 300) {
      Alert.alert('Validation Error', 'Height must be between 50 and 300 cm.');
      return;
    }
    if (isNaN(weightNum) || weightNum < 30 || weightNum > 600) {
      Alert.alert('Validation Error', 'Weight must be between 30 and 600 kg.');
      return;
    }
    if (isNaN(stepsNum) || stepsNum < 0) {
      Alert.alert('Validation Error', 'Daily step goal should be more than 10000.');
      return;
    }

    if (!username) return;

    const { error } = await supabase
      .from('USER')
      .update({ name: name.trim(), height: heightNum, weight: weightNum, daily_steps: steps })
      .eq('email', email);


    if (error) {
      console.error('Update error:', error);
      Alert.alert('Error', 'Failed to update settings.');
    } else {
      Alert.alert('Success', 'Settings updated successfully.');
    }
  };

  return (
    <View style={styles.profileContainer}>
      <Text style={styles.title}>Edit Profile</Text>

      <Text style={styles.settingLabel}>Name</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter your name"
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.settingLabel}>Weight (kg)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. 75"
        keyboardType="numeric"
        value={weight}
        onChangeText={setWeight}
      />

      <Text style={styles.settingLabel}>Height (cm)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. 180"
        keyboardType="numeric"
        value={height}
        onChangeText={setHeight}
      />
      <Text style={styles.settingLabel}>Daily step goal</Text>
      <TextInput
          style={styles.input}
          placeholder="e.g. 10000"
          keyboardType="numeric"
          value={steps}
          onChangeText={setSteps}
      />

      <TouchableOpacity style={styles.button} onPress={validateAndSave}>
        <Text style={styles.buttonText}>Save</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.button, { backgroundColor: '#ccc' }]} onPress={() => router.back()}>
        <Text style={styles.buttonText}>Cancel</Text>
      </TouchableOpacity>
    </View>
  );
};

export default SettingsScreen;

import GlobalStyles from '../assets/styles';

const styles = StyleSheet.create({
  profileContainer: {
    ...GlobalStyles.container,
    backgroundColor: GlobalStyles.colors.background,
    padding: 0,
  },
  title: {
    ...GlobalStyles.title,
    color: GlobalStyles.colors.primary,
    left: 0,
    right: 0,
    top: 25,
    textAlign: 'center',
  },
  infoContainer: {
    width: '100%',
    padding: 20,
    backgroundColor: GlobalStyles.colors.white,
    borderRadius: 10,
    marginBottom: 20,
  },
  infoText: {
    fontSize: 18,
    //color: GlobalStyles.colors.primary,
    fontWeight: '500',
    marginBottom: 10,
    textAlign: 'center',
  },
navBar: {
      ...GlobalStyles.navBar,
  },
  navBarButton: {
      ...GlobalStyles.navBarButton,

  },
  navBarButtonText: {
      ...GlobalStyles.navBarButtonText,
  },
  buttonContainer: {
    ...GlobalStyles.buttonContainer,
  },
  button: {
    ...GlobalStyles.button,
    width: '30%',
    margin: 'auto',
  },
  buttonText: {
    ...GlobalStyles.buttonText,
    whiteSpace: 'nowrap',
    fontSize: 11,
  },
  linkText: {
    ...GlobalStyles.linkText,
    marginTop: 10,
  },
  statsContainer: {
      width: '100%',
      padding: 20,
      //backgroundColor: GlobalStyles.colors.primary,
      borderColor: GlobalStyles.colors.primary,
      borderWidth: 5,
      borderRadius: 20,
      flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        marginVertical: 10,
    },
    statCard: {
      flex: 1,
      alignItems: 'center',
      backgroundColor: '#fff',
      marginHorizontal: 6,
      paddingVertical: 16,
      borderRadius: 12,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },

    statLabel: {
      marginTop: 8,
      fontSize: 14,
      color: '#666',
    },

    statValue: {
      fontSize: 16,
      fontWeight: 'bold',
      marginTop: 4,
      color: '#333',
    },
  statText: {
      fontSize: 18,
      //color: GlobalStyles.colors.primary,
      fontWeight: '500',
      marginBottom: 10,
      textAlign: 'center',
    },
    input: {
      borderWidth: 1,
      borderColor: '#ccc',
      borderRadius: 8,
      padding: 10,
      marginBottom: 16,
      fontSize: 16,
      backgroundColor: '#fff',
    },
    profileImage: {
      width: 100,
      height: 100,
      borderRadius: 50,
      margin: 'auto',
      marginTop: 20,
    },

    settingLabel: {
      fontSize: 16,
      marginBottom: 4,
      color: '#444',
    },
  activityItem: {
    backgroundColor: '#e6e6e6',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  activityText: {
    fontSize: 14,
    color: '#333',
  },
  scroller: {
  padding: 10,
  margin: 0,
  width: "100%",
  },
  postContainer: {
          backgroundColor: '#fff',
          padding: 16,
          marginVertical: 8,
          marginHorizontal: 16,
          borderRadius: 12,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
          elevation: 3,
          marginBottom: 20,
        },
        postTitle: {
          fontSize: 20,
          fontWeight: 'bold',
          marginBottom: 4,
          color: '#333',
        },
        postUser: {
          fontSize: 14,
          color: '#777',
          marginBottom: 8,
          marginLeft: 10,
        },
        postDescription: {
          fontSize: 16,
          color: '#555',
          marginBottom: 12,
        },
        likesRow: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 8,
        },
        icon: {
          color: '#e91e63',
          marginRight: 6,
        },
        likesText: {
          fontSize: 14,
          color: '#333',
        },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#fff',
    marginBottom: 10,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },

  friendAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },

  friendName: {
    fontSize: 16,
    fontWeight: '500',
  },

});