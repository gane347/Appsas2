import { Image } from 'expo-image';
import { Platform, StyleSheet, View, Text, TouchableOpacity, FlatList, TextInput  } from 'react-native';

import { Collapsible } from '@/components/Collapsible';
import { ExternalLink } from '@/components/ExternalLink';
import ParallaxScrollView from '@/components/ParallaxScrollView';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import MapView, { Polyline } from 'react-native-maps';

import React, { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../components/supabase';
import { Pedometer } from 'expo-sensors';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import Alert, { ALERT_TYPE, Toast, AlertNotificationRoot } from 'react-native-alert-notification';
//import { StepNotifications } from '../StepNotifications';
import { router } from 'expo-router';

export default function TabTwoScreen() {
    const [isPedometerAvailable, setIsPedometerAvailable] = useState('checking');
        const [stepsCount, setStepsCount] = useState(0);
        const [distance, setDistance] = useState(0);
        const [caloriesBurned, setCaloriesBurned] = useState(0);
        const [username, setUsername] = useState(null);
        const [posts, setPosts] = useState([]);
        const [activityRoutes, setActivityRoutes] = useState({});
        const [loading, setLoading] = useState(false);
        const [likedPosts, setLikedPosts] = useState(new Set()); // Store liked post IDs for efficient checking
        const [searchText, setSearchText] = useState('');

        const dailyWantedSteps = 10000;
        const [notified, setNotified] = useState(false);

        //StepNotifications(stepsCount, dailyWantedSteps, notified, setNotified);



        const calculateCalories = (steps) => {
            const caloriesPerStep = 0.04;
            setCaloriesBurned(steps * caloriesPerStep);
        };

        const getStepsSinceMidnight = async () => {
            try {
                const now = new Date();
                const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

                const result = await Pedometer.getStepCountAsync(startOfDay, now);
                if (result && result.steps !== undefined) {
                    setStepsCount(result.steps);
                    await AsyncStorage.setItem('stepsCount', result.steps.toString());
                    calculateCalories(result.steps);
                    setDistance(result.steps * 170 * 0.414 / 100000);
                } else {
                    console.log('No step count data available');
                }
            } catch (error) {
                console.log('Error fetching step count:', error);
            }
        };

        // Main data fetching - combined user and posts
        useEffect(() => {
            let subscription;
            let isMounted = true;

            const loadSteps = async () => {
                try {
                    // Retrieve stored steps
                    const storedSteps = await AsyncStorage.getItem('stepsCount');
                    if (storedSteps !== null && isMounted) {
                        const parsedSteps = parseInt(storedSteps, 10);
                        setStepsCount(parsedSteps);
                        calculateCalories(parsedSteps);
                        setDistance(parsedSteps * 170 * 0.414 / 100000);
                    }

                    // Check pedometer availability
                    const isAvailable = await Pedometer.isAvailableAsync();
                    if (isMounted) {
                        setIsPedometerAvailable(isAvailable ? 'Available' : 'Not available');
                    }

                    if (isAvailable && isMounted) {
                        try {
                            await getStepsSinceMidnight();
                        } catch (error) {
                            console.log('Error fetching step count:', error);
                        }

                        // Watch for live step updates
                        subscription = Pedometer.watchStepCount(result => {
                            if (isMounted) {
                                setStepsCount(prevSteps => {
                                    const updatedSteps = prevSteps + result.steps;
                                    AsyncStorage.setItem('stepsCount', updatedSteps.toString());
                                    calculateCalories(updatedSteps);
                                    setDistance(updatedSteps * 170 * 0.414 / 100000);
                                    return updatedSteps;
                                });
                            }
                        });
                    }
                } catch (error) {
                    console.error('Error loading steps:', error);
                }
            };

            loadSteps();

            const fetchData = async () => {
                try {
                    // Get the authenticated user
                    const { data: { user }, error: userError } = await supabase.auth.getUser();

                    if (userError || !user) {
                        console.log('Error fetching authenticated user:', userError);
                        return;
                    }

                    console.log('Auth user email:', user.email);

                    // Fetch username from USER table using email
                    const { data: userData, error: userDataError } = await supabase
                        .from('USER')
                        .select('username')
                        .eq('email', user.email)
                        .single();

                    if (userDataError || !userData) {
                        console.log('Error fetching user data:', userDataError);
                        return;
                    }

                    const userUsername = userData.username;
                    console.log('Found username:', userUsername);

                    if (isMounted) {
                        setUsername(userUsername);

                        // Now fetch posts
                        console.log('Fetching posts for user:', userUsername);

                        // Get public posts (visibility = 3)
                        const { data: publicPosts, error: publicError } = await supabase
                            .from('POST')
                            .select(`
                                   *,
                                   ACTIVITY (
                                       id,
                                       duration,
                                       step_count,
                                       distance,
                                       calories_burned,
                                       date
                                   ),
                                    USER (
                                        picture_url
                                    )
                               `)
                            .eq('visibility', 3);

                        console.log('Public posts:', publicPosts?.length || 0, publicError);
                        // Get own posts
                        const { data: ownPosts, error: ownPostsError } = await supabase
                            .from('POST')
                            .select(`
                                   *,
                                   ACTIVITY (
                                       id,
                                       duration,
                                       step_count,
                                       distance,
                                       calories_burned,
                                       date
                                   ),
                                    USER (
                                        picture_url
                                    )
                               `)
                            .eq('user', userUsername);

                        console.log('Own posts:', ownPosts?.length || 0, ownPostsError);

                        // Get friends
                        const { data: friends, error: friendError } = await supabase
                            .from('FRIEND')
                            .select('user1, user2')
                            .or(`user1.eq.${userUsername},user2.eq.${userUsername}`)
                            .eq('status', 'accepted');

                        console.log('Friends query result:', friends?.length || 0, friendError);

                        // Get friend posts if there are friends
                        let friendPosts = [];
                        if (friends && friends.length > 0) {
                            const friendUsernames = friends.map(f =>
                                f.user1 === userUsername ? f.user2 : f.user1
                            );

                            console.log('Friend usernames:', friendUsernames);

                            if (friendUsernames.length > 0) {
                                const { data: friendPostsData } = await supabase
                                .from('POST')
                                .select(`
                                       *,
                                       ACTIVITY (
                                           id,
                                           duration,
                                           step_count,
                                           distance,
                                           calories_burned,
                                           date
                                       ),
                                        USER (
                                            picture_url
                                        )
                                   `)
                                    .eq('visibility', 2)
                                    .in('user', friendUsernames);

                                friendPosts = friendPostsData || [];
                            }
                        }

                        // Combine and set posts
                        const combinedPosts = [
                            ...(publicPosts || []),
                            ...(ownPosts || []),
                            ...friendPosts
                        ];

                        // De-duplicate by post ID
                        const uniquePostsMap = new Map();
                        combinedPosts.forEach(post => {
                            uniquePostsMap.set(post.id, post);
                        });
                        const uniquePosts = Array.from(uniquePostsMap.values());

                        // Sort by date
                        uniquePosts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

                        console.log('Final posts count (deduped):', uniquePosts.length);
                        // Fetch likes for all post IDs
                        await fetchLikes(userUsername);

                        setPosts(uniquePosts);

                        const routes = {};
                        for (const post of uniquePosts) {
                          if (post.activity) { // Ensure activity and id exist
                            const routeData = await fetchRoute(post.activity);
                            if (routeData && routeData.length > 0) {
                              console.log(`Loaded route for activity ${post.activity} with ${routeData.length} points`);
                              routes[post.activity] = routeData;
                            }
                          } else {
                            console.log(`Activity or activity.id is missing for post:`, post);
                          }
                        }

                    setActivityRoutes(routes);
                    }
                } catch (error) {
                    console.error('Error in fetchData:', error);
                }
            };

            fetchData();

            return () => {
                isMounted = false;
                if (subscription) {
                    subscription.remove();
                }
            };
        }, []);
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
        const fetchLikes = async (currentUsername) => {
            if (!currentUsername) return;

            const { data: likesData, error: likesError } = await supabase
                .from('LIKE')
                .select('post')
                .eq('user', currentUsername);

            if (likesError) {
                console.log('Error fetching likes:', likesError);
                return;
            }

            const likedPostIds = new Set(likesData.map(like => like.post));
            setLikedPosts(likedPostIds);
        };
        const toggleLike = async (postId) => {
            if (!username) return; // Ensure the user is logged in

            try {
                // Check if the post is already liked
                if (likedPosts.has(postId)) {
                    // Unlike the post: Delete the like
                    await supabase
                        .from('LIKE')
                        .delete()
                        .eq('post', postId)
                        .eq('user', username);
                } else {
                    await supabase
                        .from('LIKE')
                        .insert([{ post: postId, user: username }]);
                }
                // Fetch updated likes immediately after toggle
                await fetchLikes(username);
            } catch (error) {
                console.error('Error toggling like:', error);
            }
        };
  return (
          <View style={styles.homeContainer}>
              <AlertNotificationRoot>
              </AlertNotificationRoot>
                  <FlatList
                      data={posts}
                      style={{ width: '100%', paddingHorizontal: 20, marginBottom: 40}}
                      keyExtractor={(item) => item.id.toString()}
                      ListHeaderComponent={
                          <>
                              <View style={styles.topBar}>
                                  <Text style={styles.appName}>StepZen</Text>
                                  <View style={styles.searchContainer}>
                                      <TextInput
                                        style={styles.searchInput}
                                        placeholder="Search..."
                                        value={searchText}
                                        onChangeText={setSearchText}
                                        onSubmitEditing={async () => {
                                            if (!searchText) return;

                                            const { data, error } = await supabase
                                                .from('USER')
                                                .select('username')
                                                .or(`username.eq.${searchText},email.eq.${searchText}`)
                                                .single();

                                            if (error || !data) {
                                                alert('User not found');
                                                return;
                                            }
                                            router.push(`/profile?username=${data.username}`);
                                        }}
                                        returnKeyType="search"
                                        autoCapitalize="none"
                                      />
                                      <Icon name="magnify" size={25} onPress={() => router.push(`/profile?username=${searchText}`)} />
                                  </View>
                              </View>
                              <View style={{ padding: 0 }}>
                                  <Text style={styles.title}>Home</Text>
                                  <View style={styles.statsContainer}>
                                      <Text testID="steps-count" style={styles.statText}>Steps Count: {stepsCount}</Text>
                                      <Text testID="distance" style={styles.statText}>Distance: {distance.toFixed(2)} km</Text>
                                      <Text testID="calories" style={styles.statText}>Calories Burned: {caloriesBurned.toFixed(2)} cal</Text>
                                      <Text testID="streak" style={styles.statText}>Streak: 0 days</Text>
                                  </View>

                                  {loading && <Text style={styles.statText}>Loading posts...</Text>}

                                  {posts.length === 0 &&
                                      <View style={styles.statsContainer}>
                                          <Text style={styles.statText}>No posts found</Text>
                                      </View>
                                  }
                              </View>
                          </>
                      }
                      renderItem={({ item: post }) => (
                          <View style={styles.postContainer}>
                              <Text style={styles.postTitle}>{post.title || 'Untitled'}</Text>
                              <TouchableOpacity style={{flexDirection: 'row'}} onPress={() => router.push(`/profile?username=${post.user}`)}>
                                  <Image source={{ uri: post.USER?.picture_url }} style={{width: 20, height: 20, borderRadius: 50}} />
                                  <Text style={styles.postUser}>@{post.user}</Text>
                                  <Text style={styles.postUser}>{post.ACTIVITY?.date || 'No date'}</Text>
                              </TouchableOpacity>
                              <Text style={styles.postDescription}>{post.description || 'No description'}</Text>

                              {/* Activity Data */}
                              <View style={styles.activityContainer}>
                                  <Text style={styles.activityText}>⏱ {post.ACTIVITY?.duration || '0'} s</Text>
                                  <Text style={styles.activityText}>🚶‍♂️ {post.ACTIVITY?.step_count || '0'} steps</Text>
                                  <Text style={styles.activityText}>📏 {post.ACTIVITY?.distance.toFixed(2) || '0'} km</Text>
                                  <Text style={styles.activityText}>🔥 {post.ACTIVITY?.calories_burned || '0'} cal</Text>
                              </View>
                                {/* Map */}
                                {activityRoutes[post.ACTIVITY?.id]?.length > 0 && (
                                  <MapView
                                    style={styles.map}
                                    initialRegion={getInitialRegion(post.ACTIVITY?.id)}
                                  >
                                    <Polyline
                                      coordinates={activityRoutes[post.ACTIVITY?.id]}
                                      strokeColor="#3498db"
                                      strokeWidth={5}
                                    />
                                  </MapView>
                                )}
                              {/* Like button */}
                              <TouchableOpacity style={styles.likesRow} onPress={() => toggleLike(post.id)}>
                                  <Icon
                                      name={likedPosts.has(post.id) ? 'cards-heart' : 'cards-heart-outline'}
                                      size={20}
                                      style={styles.icon}
                                  />
                                  <Text style={styles.likesText}>
                                      {post.likes + (likedPosts.has(post.id) ? 1 : 0)} {/* Update likes count dynamically */}
                                  </Text>
                              </TouchableOpacity>
                          </View>
                      )}
                  />
          </View>
      );
}
import GlobalStyles from '../../assets/styles';

const styles = StyleSheet.create({
  homeContainer: {
    ...GlobalStyles.container,
        backgroundColor: GlobalStyles.colors.background,
        padding: 0,
  },
  title: {
    ...GlobalStyles.title,
    color: GlobalStyles.colors.primary,
    top: 0,
    left: 0,
    right: 0,
    textAlign: 'center',
  },
  statsContainer: {
    width: '90%',
    //backgroundColor: GlobalStyles.colors.primary,
    borderColor: GlobalStyles.colors.primary,
    borderWidth: 5,
    borderRadius: 20,
    backgroundColor: '#fff',
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  statText: {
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

  },
  buttonText: {
    ...GlobalStyles.buttonText,
    fontSize: 7,
  },
  topBar: {
      bottom: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      justifyContent: 'space-evenly',
      backgroundColor: '#fdfaf5',
      paddingTop: 5,
      paddingBottom: 5,
      borderBottomWidth: 1,
      borderBottomColor: 'black',
    },
    appName: {
      color: GlobalStyles.colors.primary,
      fontSize: 28,
      fontWeight: '700',
      letterSpacing: 1,
      textTransform: 'uppercase',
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
      activityContainer: {
        backgroundColor: '#f2f2f2',
        padding: 12,
        borderRadius: 8,
        marginBottom: 12,
      },
      activityText: {
        fontSize: 15,
        color: '#333',
        marginBottom: 4,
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
      searchContainer: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#eee',
          borderRadius: 8,
          paddingHorizontal: 10,
          flex: 1,
          marginLeft: 30,
        },
      searchInput: {
          flex: 1,
          paddingVertical: 5,
          paddingHorizontal: 10,
        },

      map: {
        height: 150,
        marginVertical: 10,
        borderRadius: 8,
      },
});
const alertNotificationColors = [
  { //light mode
    success: {
      border: 'red',
      background: '#fff5f5',
      icon: 'red',
      title: 'red',
      message: 'black',
      primary: 'red',
    },
  },
  {//dark mode
    success: {
      border: '#660000',
      background: '#2c2c2c',
      icon: '#ff6666',
      title: '#ff6666',
      message: 'white',
      primary: '#ff4444',
    },
  },
];

