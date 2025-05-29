import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Button, Alert, StyleSheet } from 'react-native';
import { Pedometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../components/supabase';
import Activity from '../components/classes/Activity';
import Person from '../components/classes/Person';
import { router } from 'expo-router';

import * as Location from 'expo-location';
import MapView, { Marker, Polyline } from 'react-native-maps';
import Icon from '@expo/vector-icons/MaterialIcons';

const ActivityScreen = ({ navigation }) => {
  const [activity, setActivity] = useState(() => new Activity(new Person()));
  const [duration, setDuration] = useState(0);
  const [distance, setDistance] = useState(0);
  const [steps, setSteps] = useState(0); // Start with 0 steps when the activity starts
  const [calories, setCalories] = useState(0);
  const [speed, setSpeed] = useState(0);

  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [route, setRoute] = useState([]);

  useEffect(() => {
    let interval;
    let stepSubscription;

    // When the activity screen is loaded, we start tracking
    const startTrackingSteps = async () => {
      try {
        // Initialize pedometer and start tracking steps
        const isAvailable = await Pedometer.isAvailableAsync();
        if (isAvailable) {
          stepSubscription = Pedometer.watchStepCount(result => {
            setSteps(prevSteps => {
              const newSteps = prevSteps + result.steps;
              activity.updateSteps(newSteps);
              AsyncStorage.setItem('stepsCount', newSteps.toString()); // Save steps to AsyncStorage
              return newSteps;
            });
          });
        }
      } catch (error) {
        console.error('Error initializing pedometer:', error);
      }
    };

    startTrackingSteps();

    // Start timer for tracking activity stats
    interval = setInterval(() => {
      activity.updateTime(1);  // Update activity duration
      activity.calculateAvgSpeed(); // Update speed
      activity.calculateDistance(); // Update distance
      activity.calculateCaloriesBurnt(); // Update calories

      setDuration(activity.timeElapsed);
      setSpeed(activity.avgSpeed);
      setDistance(activity.distance);
      setCalories(activity.caloriesBurnt);
    }, 1000);
    const getLocationPermission = async () => {
          let { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') {
            alert('Permission to access location was denied');
            return;
          }

          // Start tracking the location
          Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              timeInterval: 1000, // Update every second
              distanceInterval: 1, // Update when user moves at least 1 meter
            },
            (newLocation) => {
              const { latitude, longitude } = newLocation.coords;

              // Add the new location to the route array
              setRoute((prevRoute) => [...prevRoute, { latitude, longitude }]);
              setLocation(newLocation);
            }
          );
        };
    getLocationPermission();
    async function getCurrentLocation() {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('Permission to access location was denied');
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      setLocation(location);
    }

    getCurrentLocation();

    return () => {
      if (stepSubscription) stepSubscription.remove();
      clearInterval(interval);
    };
  }, []);

  let text = 'Waiting...';
  if (errorMsg) {
    text = errorMsg;
  } else if (location) {
    text = JSON.stringify(location);
  }

  const handleSaveActivity = () => {
    Alert.alert(
          "Confirmation",
          "Do you wish to proceed?",
          [
            { text: "Cancel", style: "cancel" },
            { text: "OK", onPress: () => saveActivityToSupabase() }
          ]
        );
  };
  const saveActivityToSupabase = async () => {
    console.log('Saving...');

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        console.error('Error fetching authenticated user:', userError);
        return;
      }

      // ✅ Fetch the username from the USER table
      const { data: userData, error: userDataError } = await supabase
        .from('USER')
        .select('username')
        .eq('email', user.email)  // Assuming email is used to identify the user
        .single();

      if (userDataError || !userData) {
        console.error('Error fetching username:', userDataError);
        return;
      }

      // ✅ Use the fetched username for userId
      const activityData = {
        date: new Date().toISOString(),
        duration,
        step_count: steps,
        distance,
        calories_burned: calories.toFixed(0),
        userId: userData.username,  // Use the fetched username instead of user.id
      };

      const { data: insertedActivity, error } = await supabase
            .from('ACTIVITY')
            .insert([activityData])
            .select()  // Add this to get the inserted row
            .single(); // Get single row

      if (error) {
        console.error('Error inserting activity:', error);
      } else {
        console.log('Activity saved successfully!');
        await saveRouteToDatabase(insertedActivity.id, route);
        router.replace('/(tabs)/home');
      }
    } catch (error) {
      console.error('Error saving activity to Supabase:', error);
    }
  };

  const saveRouteToDatabase = async (activityId, route) => {
    try {
      // Assuming `route` is an array of { latitude, longitude }
      const routeData = route.map((point, index) => ({
        activity_id: activityId,  // Link the route to the activity
        latitude: point.latitude,
        longitude: point.longitude,
        sequence: index + 1,  // Sequence is the order of the point in the route
      }));

      // Insert the route data into the ROUTE table
      const { data, error } = await supabase.from('ROUTE').insert(routeData);

      if (error) {
        console.error('Error saving route:', error);
      } else {
        console.log('Route saved successfully:', data);
      }
    } catch (error) {
      console.error('Error saving route to database:', error);
    }
  };
  const formatDuration = (totalSeconds) => {
    const seconds = Math.floor(totalSeconds); // Ensure it's always an integer
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
  };

  return (
    <View style={styles.profileContainer}>
      <Text style={styles.title}>LETS' GO!</Text>

      <View style={styles.container}>
          <View style={styles.square1}>
            <Text style={styles.infoText}>DURATION</Text>
            <Text style={styles.infoText}>{formatDuration(duration)} min</Text>
          </View>
          <View style={styles.square1}>
            <Text style={styles.infoText}>DISTANCE</Text>
            <Text style={styles.infoText}>{distance.toFixed(2)} km</Text>
          </View>
      </View>
      <View style={styles.container}>
          <View style={styles.square1}>
            <Text style={styles.infoText}>AVG SPEED</Text>
            <Text style={styles.infoText}>{formatDuration(speed*60)} min/km</Text>
          </View>
          <View style={styles.square1}>
            <Text style={styles.infoText}>CALS BURNED</Text>
            <Text style={styles.infoText}>{calories.toFixed(2)} cal</Text>
          </View>
      </View>
      <View style={styles.container}>
          <View style={styles.square1}>
            <Text style={styles.infoText}>STEPS</Text>
            <Text style={styles.infoText}>{steps}</Text>
          </View>
          <View style={styles.square1}>
            {location && (
                <MapView
                  style={styles.map}
                  initialRegion={{
                    latitude: location.coords.latitude,
                    longitude: location.coords.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                  }}
                >
                  <Marker
                    coordinate={{
                      latitude: location.coords.latitude,
                      longitude: location.coords.longitude,
                    }}
                  >
                    <Icon name="location-on" size={30} color='#feb83d' />
                    <Polyline
                    coordinates={route} // Use the route array to plot the path
                    strokeColor="blue" // Path color
                    strokeWidth={5} // Path width
                  />
                  </Marker>
                </MapView>
              )}
          </View>
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.button} onPress={handleSaveActivity}>
          <Text style={styles.buttonText}>Finish</Text>
        </TouchableOpacity>

          <TouchableOpacity
              style={styles.button}
              onPress={() => {
                  Alert.alert(
                      'Confirm Exit',
                      'Are you sure you want to stop recording this activity and go back?',
                      [
                          { text: 'Cancel', style: 'cancel' },
                          {
                              text: 'Yes',
                              style: 'destructive',
                              onPress: () => router.replace('/(tabs)/home'),
                          },
                      ]
                  );
              }}
          >
              <Text style={styles.buttonText}>Go Back</Text>
          </TouchableOpacity>
      </View>
    </View>
  );
};

export default ActivityScreen;
import GlobalStyles from '../assets/styles';

const styles = StyleSheet.create({
  profileContainer: {
    ...GlobalStyles.container,
    backgroundColor: GlobalStyles.colors.background,
    padding: 10,
  },
  title: {
    ...GlobalStyles.title,
    color: GlobalStyles.colors.primary,
    top: 0,
    left: 0,
    right: 0,
    bottom: 10,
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
    fontSize: 25,
    color: 'black',
    fontWeight: '500',
    marginBottom: 10,
    textAlign: 'center',
    fontWeight: "bold",
  },
  buttonContainer: {
    ...GlobalStyles.buttonContainer,
  },
  button: {
    ...GlobalStyles.button,
    minWidth: '40%',
  },
  buttonText: {
    ...GlobalStyles.buttonText,
  },
  linkText: {
    ...GlobalStyles.linkText,
    marginTop: 10,
  },
  container:{
    flexDirection: "row",
    justifyContent: "space-between",
  },
  square1: {
    width: "50%", // Two squares per row
    aspectRatio: 1, // Makes it a square
    borderTopWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  button: {
      ...GlobalStyles.button,
      width: '50%',
      margin: 'auto',
    },
    buttonText: {
      ...GlobalStyles.buttonText,
    },
  postButton: {
    ...GlobalStyles.button,
    width: '30%',
    margin: 'auto',
    marginBottom: -5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  postButtonDisabled: {
    opacity: 0.5,
},
  postButtonText: {
    ...GlobalStyles.buttonText,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
},
modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    width: '90%',
    maxWidth: 400,
},
modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
},
input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 10,
    marginBottom: 15,
    backgroundColor: '#f5f5f5',
},
textArea: {
    height: 100,
    textAlignVertical: 'top',
},
modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
},
modalButton: {
    flex: 1,
    margin: 5,
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
},
cancelButton: {
  ...GlobalStyles.button,
  width: '30%',
  margin: 'auto',
  marginBottom: -5,
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#ff4444',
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
        marginBottom: 20,
        // iOS shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 5,

        // Android shadow
        elevation: 5,  // Elevation adds shadow on Android
      },
    statText: {
        fontSize: 18,
        //color: GlobalStyles.colors.primary,
        fontWeight: '500',
        marginBottom: 10,
        textAlign: 'center',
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
    map : {
      width: '100%',
      height: '100%',
      borderRadius: 50,

    },
});
