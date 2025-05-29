import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, ActivityIndicator, FlatList, StyleSheet, Alert } from 'react-native';
import { supabase } from '../../components/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { router, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import MapView, { Polyline } from 'react-native-maps';

const ProfileScreen = ({ route, navigation }: any) => {
  const [viewerUsername, setViewerUsername] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [stats, setStats] = useState({
    distance: 0,
    steps: 0,
    calories: 0
  });
  const [posts, setPosts] = useState([]);
  const [activityRoutes, setActivityRoutes] = useState({});
  const [likedPosts, setLikedPosts] = useState(new Set());
  const { username } = useLocalSearchParams();


  // Combined useEffect for initial data loading
  useEffect(() => {
    let isMounted = true;
    loadProfileData();
    return () => {
      isMounted = false;
    };
  }, [username]);

  const loadProfileData = async () => {
        try {
          setLoading(true);

          // 1. Get the authenticated user
          const { data: { user }, error: userError } = await supabase.auth.getUser();

          if (userError || !user) {
            console.log('Error fetching authenticated user:', userError);
            setProfileUsername("User not found");
            setLoading(false);
            return;
          }

          // 2. Get the viewer's username
          const viewerUsernameData = await getCurrentUsername(user.email);
          setViewerUsername(viewerUsernameData);

          // 3. Determine which profile to show (from route params or default to current user)
          // Safely access route parameters
          const targetUsername = username || viewerUsernameData;
          setProfileUsername(targetUsername);
          setIsOwnProfile(!username || username === viewerUsernameData);

          if (targetUsername) {
            const userExists = await fetchUserProfile(targetUsername);

            if (userExists) {
                // Only fetch stats and posts if user exists
                await fetchStats(targetUsername);
                await fetchPostsAndLikes(targetUsername, viewerUsernameData);
              } else {
                // Reset stats and posts for non-existent user
                setStats({ distance: 0, steps: 0, calories: 0 });
                setPosts([]);
              }
          }
      setLoading(false);
        } catch (error) {
          console.error('Error loading profile data:', error);
        } finally {
          if (isMounted) {
            setLoading(false);
          }
        }
      };
  // Helper function to get username from email
  const getCurrentUsername = async (email: string) => {
    const { data, error } = await supabase
      .from('USER')
      .select('username')
      .eq('email', email)
      .single();
    return data?.username || null;
  };

  // Helper function to fetch user profile
  const fetchUserProfile = async (username: string) => {
    const { data, error } = await supabase
      .from('USER')
      .select('name, picture_url')
      .eq('username', username)
      .single();


  if (error) {
    if (error.code === 'PGRST116') { // No rows returned
      setUserInfo({ name: 'User not found', picture_url: null });
    } else {
      console.error('Error fetching user profile:', error);
      setUserInfo({ name: 'Error loading profile', picture_url: null });
    }
    return false;
  }
  setUserInfo(data); // Set the user info for existing profiles
    return true; // Indicate success
  };

  // Helper function to fetch user statistics
  const fetchStats = async (username: string) => {
    const { data, error } = await supabase
      .from('ACTIVITY')
      .select('distance, step_count, calories_burned')
      .eq('userId', username);

    if (error || !data) {
      console.error('Error fetching user stats:', error);
      return;
    }

    const totals = data.reduce(
      (acc, activity) => ({
        distance: acc.distance + (activity.distance || 0),
        steps: acc.steps + (activity.step_count || 0),
        calories: acc.calories + (activity.calories_burned || 0)
      }),
      { distance: 0, steps: 0, calories: 0 }
    );

    setStats(totals);
  };

  // Helper function to fetch posts and likes
  const fetchPostsAndLikes = async (profileUser: string, viewerUser: string) => {
    try {
      let publicPosts = [];
      let friendPosts = [];
      let privatePosts = [];

      // Fetch appropriate posts based on relationship
      if (!isOwnProfile) {
        // Public posts (visible to everyone)
        const { data: pubData, error: publicPostsError } = await supabase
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
          .eq('user', profileUser)
          .eq('visibility', 3);

        if (publicPostsError) {
          console.error('Error fetching public posts:', publicPostsError);
        } else {
          publicPosts = pubData || [];
        }

        // Check friendship status to determine if friend posts should be fetched
        const { data: friendship, error: friendError } = await supabase
          .from('FRIEND')
          .select('user1, user2')
          .or(`user1.eq.${viewerUser},user2.eq.${viewerUser}`)
          .eq('status', 'accepted');

        const isFriend = friendship?.some(
          (relation) =>
            (relation.user1 === viewerUser && relation.user2 === profileUser) ||
            (relation.user2 === viewerUser && relation.user1 === profileUser)
        );

        if (isFriend) {
          // Friend posts (visible to friends only)
          const { data: friendData, error: friendPostsError } = await supabase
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
            .eq('user', profileUser)
            .eq('visibility', 2);

          if (friendPostsError) {
            console.error('Error fetching friend posts:', friendPostsError);
          } else {
            friendPosts = friendData || [];
          }
        }
      } else {
        // If viewing own profile, fetch all posts
        const { data: privData, error: privatePostsError } = await supabase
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
          .eq('user', profileUser);

        if (privatePostsError) {
          console.error('Error fetching profile posts:', privatePostsError);
        } else {
          privatePosts = privData || [];
        }
      }

      // Combine and deduplicate posts
      const combinedPosts = [...publicPosts, ...friendPosts, ...privatePosts];
      const uniquePostsMap = new Map();
      combinedPosts.forEach(post => {
        uniquePostsMap.set(post.id, post);
      });

      const uniquePosts = Array.from(uniquePostsMap.values());
      uniquePosts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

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
      // Fetch liked posts for the viewer
      if (viewerUser) {
        const { data: likesData, error: likesError } = await supabase
          .from('LIKE')
          .select('post')
          .eq('user', viewerUser);

        if (likesError) {
          console.log('Error fetching likes:', likesError);
        } else {
          const likedPostIds = new Set(likesData.map(like => like.post));
          setLikedPosts(likedPostIds);
        }
      }
    } catch (error) {
      console.error('Error fetching posts and likes:', error);
    }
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
  // Handle like/unlike toggle
  const toggleLike = async (postId) => {
    if (!viewerUsername) return; // Ensure the user is logged in

    try {
      // Check if the post is already liked
      if (likedPosts.has(postId)) {
        // Unlike the post: Delete the like
        await supabase
          .from('LIKE')
          .delete()
          .eq('post', postId)
          .eq('user', viewerUsername);

        setLikedPosts(prev => {
          const updated = new Set(prev);
          updated.delete(postId); // Remove the like
          return updated;
        });
      } else {
        // Like the post: Insert a like
        await supabase
          .from('LIKE')
          .insert([{ post: postId, user: viewerUsername }]);

        setLikedPosts(prev => {
          const updated = new Set(prev);
          updated.add(postId); // Add the like
          return updated;
        });
      }
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    await AsyncStorage.multiRemove(['rememberUser', 'userSession']);
    router.replace('/');
  };

  // Friend Button Component
  const FriendButton = () => {
    const [buttonText, setButtonText] = useState('Add Friend');
    const [disabled, setDisabled] = useState(false);

    useEffect(() => {
      const checkFriendshipStatus = async () => {
        if (!viewerUsername || !profileUsername) return;

        const { data: existing, error } = await supabase
          .from('FRIEND')
          .select('*')
          .or(`and(user1.eq.${viewerUsername},user2.eq.${profileUsername}),and(user1.eq.${profileUsername},user2.eq.${viewerUsername})`)
          .maybeSingle();

        if (existing) {
          if (existing.status === 'pending') {
            if (existing.user1 === viewerUsername) {
              // 👇 You sent the request
              setButtonText('Request Sent');
            } else {
              // 👇 They sent you the request
              setButtonText('Accept Request');
            }
          } else if (existing.status === 'accepted') {
            setButtonText('Already Friends');
          }
        }
      };

      checkFriendshipStatus();
    }, [viewerUsername, profileUsername]);
    const handleButtonPress = () => {
        if (buttonText === 'Add Friend') {
            sendFriendRequest();
        } else if (buttonText === 'Accept Request') {
            acceptFriendRequest();
        } else if (buttonText === 'Already Friends') {
            // Remove Friend
            removeFriend();
        } else if (buttonText === 'Request Sent') {
            // Unsend Request
            unsendFriendRequest();
        }
    }
    const sendFriendRequest = async () => {
      if (!viewerUsername || !profileUsername) return;

      const { error: insertError } = await supabase
        .from('FRIEND')
        .insert([
          { user1: viewerUsername, user2: profileUsername, status: 'pending' }
        ]);

      if (!insertError) {
        setButtonText('Request Sent');
      } else {
        console.error('Error sending friend request:', insertError);
      }
    };
    const unsendFriendRequest = async () => {
      if (!viewerUsername || !profileUsername) return;
    const { data: existing, error } = await supabase
        .from('FRIEND')
        .select('*')
        .or(
          `and(user1.eq.${viewerUsername},user2.eq.${profileUsername}),and(user1.eq.${profileUsername},user2.eq.${viewerUsername})`
        )
        .maybeSingle();

      // Check if there's an existing 'pending' request
      if (existing && existing.status === 'pending') {
        const { error: deleteError } = await supabase
          .from('FRIEND')
          .delete()
          .match({
            user1: existing.user1,
            user2: existing.user2,
            status: 'pending',
          });

        if (!deleteError) {
          setButtonText('Add Friend'); // Reset button text after deleting
        } else {
          console.error('Error deleting friend request:', deleteError);
        }
      } else {
        console.log('No pending request found to delete');
      }
    };
    const removeFriend = async () => {
      if (!viewerUsername || !profileUsername) return;

      // Show the confirmation alert
      Alert.alert(
        "Are you sure?", // Title
        "Do you want to remove this user from your friends?", // Message
        [
          {
            text: "No", // Button for 'No' action
            onPress: () => console.log("Friend removal canceled"),
            style: "cancel", // Style for 'No' button
          },
          {
            text: "Yes", // Button for 'Yes' action
            onPress: async () => {
              // Proceed to remove friend
              const { data: existing, error } = await supabase
                .from('FRIEND')
                .select('*')
                .or(
                  `and(user1.eq.${viewerUsername},user2.eq.${profileUsername}),and(user1.eq.${profileUsername},user2.eq.${viewerUsername})`
                )
                .maybeSingle();

              // If a friendship exists, remove it
              if (existing && existing.status === 'accepted') {
                const { error: deleteError } = await supabase
                  .from('FRIEND')
                  .delete()
                  .match({
                    user1: existing.user1,
                    user2: existing.user2,
                    status: 'accepted',
                  });

                if (!deleteError) {
                  setButtonText('Add Friend'); // Reset button text after removal
                  console.log('Friend removed successfully');
                } else {
                  console.error('Error removing friend:', deleteError);
                }
              } else {
                console.log('No active friendship found to remove');
              }
            },
          },
        ],
      );
    };
    return (
      <TouchableOpacity style={styles.button} onPress={handleButtonPress} disabled={disabled}>
        <Text style={styles.buttonText}>{buttonText}</Text>
      </TouchableOpacity>
    );
  };

  // Function to navigate to friends list with correct parameters
  const navigateToFriendsList = () => {
    // Make sure we're passing the current profile's username, not the viewer's
    router.push(`/friendsList?username=${profileUsername}`);
  };

  return (
    <View style={styles.profileContainer}>
      <FlatList
        data={posts}
        style={{ width: '100%', paddingHorizontal: 20, marginBottom: 40}}
        keyExtractor={(item) => item.id.toString()}
        ListHeaderComponent={
          <>
            <View style={{flexDirection: 'row', margin: 'auto'}}>
              {userInfo?.picture_url && (
                <Image source={{ uri: userInfo.picture_url }} style={styles.profileImage} />
              )}
              <View>
                <Text style={styles.title}>{userInfo?.name}</Text>
                <Text style={[styles.title, {fontSize: 25, top: -5}]}>@{profileUsername}</Text>
              </View>
            </View>

            <View style={styles.statsContainer}>
              <View style={styles.statCard}>
                <Icon name="run" size={24} color="#4CAF50" />
                <Text style={styles.statLabel}>Distance</Text>
                <Text style={styles.statValue}>{stats.distance.toFixed(2)} km</Text>
              </View>
              <View style={styles.statCard}>
                <Icon name="fire" size={24} color="#F44336" />
                <Text style={styles.statLabel}>Calories</Text>
                <Text style={styles.statValue}>{stats.calories.toFixed(2)} cal</Text>
              </View>
              <View style={styles.statCard}>
                <Icon name="walk" size={24} color="#2196F3" />
                <Text style={styles.statLabel}>Steps</Text>
                <Text style={styles.statValue}>{stats.steps.toFixed(0)}</Text>
              </View>
            </View>

            {isOwnProfile ? (
              <View style={[styles.statsContainer, { padding: 0 }]}>
                <TouchableOpacity style={styles.button} onPress={navigateToFriendsList}>
                  <Text style={styles.buttonText}>View Friends</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.button} onPress={() => router.push('/settings')}>
                  <Text style={styles.buttonText}>Settings</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, { backgroundColor: '#f44336' }]} onPress={handleLogout}>
                  <Text style={styles.buttonText}>Log out</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[styles.statsContainer, { padding: 0 }]}>
                <TouchableOpacity style={styles.button} onPress={navigateToFriendsList}>
                  <Text style={styles.buttonText}>View Friends</Text>
                </TouchableOpacity>
                <FriendButton />
              </View>
            )}
            {loading && <Text style={styles.statText}>Loading posts...</Text>}
          </>
        }
        renderItem={({ item: post }) => (
          <View style={styles.postContainer}>
            <Text style={styles.postTitle}>{post.title || 'Untitled'}</Text>
            <TouchableOpacity style={{flexDirection: 'row'}} onPress={() => router.push('/(tabs)/profile', { username: post.user })}>
              <Image source={{ uri: post.USER?.picture_url }} style={{width: 20, height: 20, borderRadius: 50}} />
              <Text style={styles.postUser}>@{post.user}</Text>
              <Text style={styles.postUser}>{post.ACTIVITY?.date || 'No date'}</Text>
            </TouchableOpacity>
            <Text style={styles.postDescription}>{post.description || 'No description'}</Text>

            {/* Activity Data */}
            <View style={styles.activityContainer}>
              <Text style={styles.activityText}>⏱ {post.ACTIVITY?.duration || 'N/A'} mins</Text>
              <Text style={styles.activityText}>🚶‍♂️ {post.ACTIVITY?.step_count} steps</Text>
              <Text style={styles.activityText}>📏 {post.ACTIVITY?.distance.toFixed(2) || 'N/A'} km</Text>
              <Text style={styles.activityText}>🔥 {post.ACTIVITY?.calories_burned} cal</Text>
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
};

export default ProfileScreen;

import GlobalStyles from '../../assets/styles';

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

  map: {
      width: '100%',  // Add this
    height: 150,
    marginVertical: 10,
    borderRadius: 8,
  },
});