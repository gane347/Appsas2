import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, FlatList, Modal, TextInput, StyleSheet } from 'react-native';
import MapView, { Polyline } from 'react-native-maps';
import { supabase } from '../../components/supabase';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

const ViewActivities = ({ navigation }: any) => {
  const [duration, setDuration] = useState<number | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [steps, setSteps] = useState<number | null>(null);
  const [calories, setCalories] = useState<number | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState([]);
  const [activityRoutes, setActivityRoutes] = useState({});
  // posting states
  const [isPosting, setIsPosting] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState(null);
  const [postTitle, setPostTitle] = useState('Activity Share');
  const [postDescription, setPostDescription] = useState('Check out my activity!');
  const [visibility, setVisibility] = useState(3); // Default to public
  useEffect(() => {
    const fetchUserData = async () => {
      setLoading(true);

      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        console.log('Error fetching authenticated user:', userError);
        setLoading(false);
        return;
      }

      // Fetch username
      const { data: userData, error: userDataError } = await supabase
        .from('USER')
        .select('username')
        .eq('email', user.email)
        .single();

      if (userDataError || !userData) {
        console.log('Error fetching user data:', userDataError);
        setLoading(false);
        return;
      }

      setUsername(userData.username);
      setLoading(false);
    };

    fetchUserData();
  }, []);

  useEffect(() => {
    if (username) {
      fetchActivities();
    }
  }, [username]);

  const fetchActivities = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('ACTIVITY')
        .select('*')
        .eq('userId', username)
        .order('date', { ascending: false });

      if (error) {
        console.error('Error fetching activities:', error);
        setLoading(false);
        return;
      }

      setActivities(data);

      // Fetch routes for all activities
      const routes = {};
      for (const activity of data) {
        const routeData = await fetchRoute(activity.id);
        if (routeData && routeData.length > 0) {
          console.log(`Loaded route for activity ${activity.id} with ${routeData.length} points`);
          routes[activity.id] = routeData;
        }
      }
      setActivityRoutes(routes);
    } catch (err) {
      console.error("Error in fetchActivities:", err);
    }
    setLoading(false);
  };

  const fetchRoute = async (activityId) => {
    try {
      const { data, error } = await supabase
        .from('ROUTE')
        .select('latitude, longitude, sequence')
        .eq('activity_id', activityId)
        .order('sequence', { ascending: true });

      if (error) {
        console.error(`Error fetching route for activity ${activityId}:`, error);
        return [];
      }

      // Make sure data exists, has items, and values are numbers
      if (!data || data.length === 0) {
        console.log(`No route data for activity ${activityId}`);
        return [];
      }

      // Convert string values to numbers if needed and validate coordinates
      const validPoints = data.map(({ latitude, longitude }) => ({
        latitude: typeof latitude === 'string' ? parseFloat(latitude) : latitude,
        longitude: typeof longitude === 'string' ? parseFloat(longitude) : longitude,
      })).filter(point =>
        !isNaN(point.latitude) &&
        !isNaN(point.longitude) &&
        Math.abs(point.latitude) <= 90 &&
        Math.abs(point.longitude) <= 180
      );

      console.log(`Activity ${activityId} route: ${validPoints.length} valid points out of ${data.length}`);
      return validPoints;
    } catch (err) {
      console.error(`Exception in fetchRoute for activity ${activityId}:`, err);
      return [];
    }
  };

  const handlePostPress = (activityId) => {
    setSelectedActivityId(activityId);
    setPostTitle('Activity Share');
    setPostDescription('Check out my activity!');
    setModalVisible(true);
  };

  const getInitialRegion = (activityId) => {
    const route = activityRoutes[activityId] || [];
    if (route.length > 0) {
      // Calculate the bounding box for all coordinates
      let minLat = route[0].latitude;
      let maxLat = route[0].latitude;
      let minLng = route[0].longitude;
      let maxLng = route[0].longitude;

      route.forEach(coord => {
        minLat = Math.min(minLat, coord.latitude);
        maxLat = Math.max(maxLat, coord.latitude);
        minLng = Math.min(minLng, coord.longitude);
        maxLng = Math.max(maxLng, coord.longitude);
      });

      // Calculate center and deltas
      const centerLat = (minLat + maxLat) / 2;
      const centerLng = (minLng + maxLng) / 2;
      // Add some padding
      const latDelta = (maxLat - minLat) * 1.2 || 0.01;
      const lngDelta = (maxLng - minLng) * 1.2 || 0.01;

      return {
        latitude: centerLat,
        longitude: centerLng,
        latitudeDelta: Math.max(latDelta, 0.01),
        longitudeDelta: Math.max(lngDelta, 0.01),
      };
    }

    // Default region if no route exists
    return {
      latitude: 37.78825,
      longitude: -122.4324,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    };
  };

  const uploadPost = async () => {
    if (!username || isPosting || !selectedActivityId) return;

    setIsPosting(true);
    try {
      const { data: post, error: postError } = await supabase
        .from('POST')
        .insert([{
          user: username,
          title: postTitle,
          description: postDescription,
          visibility: visibility,
          activity: selectedActivityId,
          created_at: new Date().toISOString()
        }])
        .select()
        .single();

      if (postError) {
        console.error('Error creating post:', postError);
        alert('Failed to create post');
        return;
      }

      alert('Activity posted successfully!');
      setModalVisible(false);

    } catch (error) {
      console.error('Error:', error);
      alert('Something went wrong');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <View style={styles.profileContainer}>
      <FlatList
        data={activities}
        style={styles.scroller}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.activityItem}>
            <Text style={styles.activityText}>
             <Icon name="calendar" size={20}/>️ {new Date(item.date).toLocaleDateString()} -
             <Icon name="timer" size={20}/>️ {item.duration} sec
            </Text>
            <Text style={styles.activityText}>
              <Icon name="shoe-print" size={20}/>️ {item.step_count} steps |
              <Icon name="map-marker-distance" size={20}/>️ {item.distance.toFixed(2)} km |
              <Icon name="fire" size={20}/>️ {item.calories_burned.toFixed(2)} kcal
            </Text>

            {/* Only show map if route exists */}
            {activityRoutes[item.id]?.length > 0 && (
              <MapView
                style={styles.map}
                initialRegion={getInitialRegion(item.id)}
              >
                <Polyline
                  coordinates={activityRoutes[item.id]}
                  strokeColor="#3498db"
                  strokeWidth={5}
                />
              </MapView>
            )}

            <TouchableOpacity
              style={[styles.postButton]}
              onPress={() => handlePostPress(item.id)}
            >
              <Icon
                name="share"
                size={20}
                style={{ color: 'white' }}
              />
              <Text style={styles.postButtonText}>Post</Text>
            </TouchableOpacity>
          </View>
        )}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>My Activities</Text>
            <View style={styles.container}>
              <TouchableOpacity style={styles.button} onPress={() => router.replace('/recordActivity')}>
                <Text style={styles.buttonText}>Start recording!</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.title}>Past Activities</Text>
            {loading && <Text>Loading...</Text>}
            {activities.length === 0 && !loading && <Text>No past activities found.</Text>}
          </>
        }
        contentContainerStyle={{ paddingBottom: 100 }}
      />

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create Post</Text>

            <TextInput
              style={styles.input}
              value={postTitle}
              onChangeText={setPostTitle}
              placeholder="Enter post title"
              placeholderTextColor="#666"
            />

            <TextInput
              style={[styles.input, styles.textArea]}
              value={postDescription}
              onChangeText={setPostDescription}
              placeholder="Enter post description"
              placeholderTextColor="#666"
              multiline
              numberOfLines={4}
            />
            <View style={styles.pickerContainer}>
              <Text style={styles.pickerLabel}>Visibility:</Text>
              <TouchableOpacity
                style={[styles.visibilityOption, visibility === 3 && styles.selectedVisibility]}
                onPress={() => setVisibility(3)}
              >
                <Text style={[styles.visibilityText, visibility === 3 && styles.selectedVisibilityText]}>Public</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.visibilityOption, visibility === 2 && styles.selectedVisibility]}
                onPress={() => setVisibility(2)}
              >
                <Text style={[styles.visibilityText, visibility === 2 && styles.selectedVisibilityText]}>Friends Only</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.visibilityOption, visibility === 1 && styles.selectedVisibility]}
                onPress={() => setVisibility(1)}
              >
                <Text style={[styles.visibilityText, visibility === 1 && styles.selectedVisibilityText]}>Private</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.buttonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.postButton]}
                onPress={uploadPost}
                disabled={isPosting}
              >
                <Text style={styles.buttonText}>
                  {isPosting ? 'Posting...' : 'Post'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

import GlobalStyles from '../../assets/styles';
// You'll need to add your styles back here
const styles = StyleSheet.create({
  profileContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    paddingTop:50,
  },
  scroller: {
    flex: 1,
  },
  container: {
    padding: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginVertical: 10,
    textAlign: 'center',
  },
  button: {
    ...GlobalStyles.button,
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 25,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  activityItem: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    marginHorizontal: 10,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
  },
  activityText: {
    fontSize: 16,
    marginBottom: 8,
  },
  map: {
    height: 150,
    marginVertical: 10,
    borderRadius: 8,
  },
  postButton: {
    ...GlobalStyles.button,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
    alignSelf: 'flex-end',
    gap: 5,
  },
  postButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    width: '80%',
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#f0f0f0',
    padding: 10,
    borderRadius: 5,
    marginBottom: 10,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 15,
  },
  modalButton: {
    flex: 1,
    padding: 10,
    borderRadius: 5,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  cancelButton: {
      ...GlobalStyles.button,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 15,
      borderRadius: 20,
      alignSelf: 'flex-end',
      gap: 5,
      backgroundColor: '#ccc',
  },
  pickerContainer: {
    marginTop: 10,
    marginBottom: 15,
  },
  pickerLabel: {
    fontSize: 16,
    marginBottom: 8,
    fontWeight: '500',
  },
  visibilityOption: {
    padding: 10,
    marginVertical: 4,
    borderRadius: 5,
    backgroundColor: '#f0f0f0',
  },
  selectedVisibility: {
    backgroundColor: GlobalStyles.colors.primary,
  },
  visibilityText: {
    textAlign: 'center',
    fontSize: 14,
  },
  selectedVisibilityText: {
    color: 'white',
  },
});

export default ViewActivities;