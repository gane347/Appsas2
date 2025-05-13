import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, Image, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from '../components/supabase';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';

const FriendsScreen = ({ route, navigation }: any) => {
  // Extract the username from route params and log it to check if it's being received
  const usernameFromRoute = route?.params?.username;
  console.log("FriendsScreen received username from route:", usernameFromRoute);

  const [friends, setFriends] = useState<any[]>([]);
  const [friendRequests, setFriendRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [currentUserUsername, setCurrentUserUsername] = useState<string | null>(null);

  useEffect(() => {
    fetchFriends();
  }, [usernameFromRoute]); // Re-run when username param changes

  const fetchFriends = async () => {
    setLoading(true);
    try {
      // Get the authenticated user
      const { data: { user }, error: usernameError } = await supabase.auth.getUser();

      if (usernameError || !user) {
        console.log('Error fetching authenticated user:', usernameError);
        setLoading(false);
        return;
      }

      // Fetch username from USER table using email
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

      const userUsername = userData.username;
      setCurrentUserUsername(userUsername);

      // IMPORTANT: Use the route parameter if it exists, and only fall back to current user if needed
      // Store in a local variable for immediate use in this function
      const targetUsername = usernameFromRoute || userUsername;
      console.log("Using target username for friends fetch:", targetUsername);

      // Check if viewing own profile - use the local variable for consistent behavior
      const viewingOwnProfile = targetUsername === userUsername;
      setIsOwnProfile(viewingOwnProfile);

      // Step 1: Fetch accepted friendships where this user is user1
      const { data: sent, error: sentError } = await supabase
        .from('FRIEND')
        .select('*')
        .eq('status', 'accepted')
        .eq('user1', targetUsername);

      console.log('Sent friends (user1):', sent);
      if (sentError) console.error('Error fetching sent friendships:', sentError);

      // Step 2: Fetch accepted friendships where this user is user2
      const { data: received, error: recvError } = await supabase
        .from('FRIEND')
        .select('*')
        .eq('status', 'accepted')
        .eq('user2', targetUsername);

      console.log('Received friends (user2):', received);
      if (recvError) console.error('Error fetching received friendships:', recvError);

      const allFriends = [...(sent || []), ...(received || [])];
      console.log('Combined friend rows:', allFriends);

      // Step 3: Extract friend usernames
      const friendUsernames = allFriends.map(f =>
        f.user1 === targetUsername ? f.user2 : f.user1
      );
      console.log('Resolved friend usernames:', friendUsernames);

      if (friendUsernames.length === 0) {
        console.log('No friends found.');
        setFriends([]);
        setLoading(false);
        return;
      }

      // Step 4: Fetch user info for friend usernames
      const { data: users, error: userError } = await supabase
        .from('USER')
        .select('username, name, picture_url')
        .in('username', friendUsernames);

      console.log('Fetched user profiles:', users);
      if (userError) console.error('Error fetching friend user data:', userError);

      // Step 5: Fetch friend requests - only if viewing own profile
      // Use the local viewingOwnProfile variable, not the state variable
      if (viewingOwnProfile) {
        const { data: requests, error: reqError } = await supabase
          .from('FRIEND')
          .select('*')
          .eq('status', 'pending')
          .eq('user2', userUsername); // Always fetch requests for current user

        console.log('Friend requests:', requests);
        if (reqError) console.error('Error fetching friend requests:', reqError);

        const requestUsernames = requests?.map(f => f.user1) || [];

        if (requestUsernames.length > 0) {
          const { data: userRequest, error: userRequestError } = await supabase
            .from('USER')
            .select('username, name, picture_url')
            .in('username', requestUsernames);

          console.log('Fetched user profiles for requests:', userRequest);
          if (userRequestError) console.error('Error fetching request user data:', userRequestError);

          setFriendRequests(userRequest || []);
        } else {
          setFriendRequests([]);
        }
      } else {
        // If not viewing own profile, clear any friend requests
        setFriendRequests([]);
      }

      setFriends(users || []);
    } catch (error) {
      console.error('Error in fetchFriends:', error);
    } finally {
      setLoading(false);
    }
  };

  const acceptRequest = async (requesterUsername: string) => {
    if (!currentUserUsername) return;

    const { error } = await supabase
      .from('FRIEND')
      .update({ status: 'accepted' })
      .eq('user1', requesterUsername)
      .eq('user2', currentUserUsername);

    if (error) {
      console.error('Error accepting friend request:', error);
      return;
    }

    fetchFriends(); // Refresh list
  };

  const declineRequest = async (requesterUsername: string) => {
    if (!currentUserUsername) return;

    const { error } = await supabase
      .from('FRIEND')
      .delete()
      .eq('user1', requesterUsername)
      .eq('user2', currentUserUsername);

    if (error) {
      console.error('Error declining friend request:', error);
      return;
    }

    fetchFriends(); // Refresh list
  };

  const renderFriend = ({ item }: any) => (
    <TouchableOpacity
      style={styles.friendCard}
      onPress={() => router.push('/(tabs)/profile', { username: item.username })}
    >
      <Image
        source={{ uri: item.picture_url || 'https://fastly.picsum.photos/id/295/100/100.jpg?hmac=94ML4pZHH5noxaWO7PZQRVND7lKEGB7yzirdjMxqEvI' }}
        style={styles.friendAvatar}
      />
      <Text style={styles.friendName}>{item.name || item.username}</Text>
    </TouchableOpacity>
  );

  const renderFriendRequest = ({ item }: any) => (
    <TouchableOpacity
      style={styles.friendCard}
      onPress={() => router.push('/(tabs)/profile', { username: item.username })}
    >
      <Image
        source={{ uri: item.picture_url || 'https://fastly.picsum.photos/id/295/100/100.jpg?hmac=94ML4pZHH5noxaWO7PZQRVND7lKEGB7yzirdjMxqEvI' }}
        style={styles.friendAvatar}
      />
      <Text style={styles.friendName}>{item.name || item.username}</Text>
      <TouchableOpacity onPress={() => acceptRequest(item.username)}>
        <Icon name="check" size={24} color="#4CAF50" />
      </TouchableOpacity>
      <TouchableOpacity onPress={() => declineRequest(item.username)}>
        <Icon name="close" size={24} color="#FF0000" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.profileContainer}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <View style={styles.profileContainer}>
      {isOwnProfile ? (
        <>
          <Text style={styles.title}>Friend Requests</Text>
          {friendRequests.length === 0 ? (
            <Text style={{ textAlign: 'center' }}>No friend requests.</Text>
          ) : (
            <FlatList
              data={friendRequests}
              renderItem={renderFriendRequest}
              keyExtractor={(item) => item.username}
              style={{ paddingHorizontal: 20, marginBottom: -300, padding: 0 }}
            />
          )}
        </>
      ) : null}
      <Text style={styles.title}>Friends</Text>
      {friends.length === 0 ? (
        <Text style={{ textAlign: 'center' }}>No accepted friends yet.</Text>
      ) : (
        <FlatList
          data={friends}
          renderItem={renderFriend}
          keyExtractor={(item) => item.username}
          style={{ paddingHorizontal: 20 }}
        />
      )}
    </View>
  );
};

export default FriendsScreen;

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