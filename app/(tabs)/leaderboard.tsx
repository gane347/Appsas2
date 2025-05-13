import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, Dimensions, StyleSheet } from 'react-native';
import { supabase } from '../../components/supabase';

const LeaderboardScreen = ({ navigation }: any) => {
    const [selectedTab, setSelectedTab] = useState('all');
    const [leaderboardData, setLeaderboardData] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchLeaderboard = useCallback(async () => {
        setLoading(true);

        const now = new Date();
        let filterDate = null;

        if (selectedTab === 'month') {
            filterDate = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (selectedTab === 'week') {
            filterDate = new Date(now);
            filterDate.setDate(now.getDate() - now.getDay());
        }

        let query = supabase
            .from('ACTIVITY')
            .select('duration, distance, step_count, calories_burned, date, userId')
            .order('distance', { ascending: false });

        if (filterDate) {
            query = query.gte('date', filterDate.toISOString());
        }

        const { data: data, error: error } = await query;
        if (error) {
            console.error('Error fetching leaderboard data:', error);
            setLoading(false);
            return;
        }
        const rawData = JSON.parse(JSON.stringify(data)); // deep clone to avoid frozen objects
        // Sujungiam visa distance kiekvienam user
        const userDistanceMap: Record<string, number> = {};

        rawData.forEach((record) => {
            if (userDistanceMap[record.userId]) {
                userDistanceMap[record.userId] += record.distance;
            } else {
                userDistanceMap[record.userId] = record.distance;
            }
        });

        // Convert the map to an array of objects
        let combinedData = Object.entries(userDistanceMap).map(([userId, totalDistance]) => ({
            userId,
            totalDistance,
        }));

        // For each record, query the USER table to get the username.
        const updatedData = await Promise.all(
            combinedData.map(async (record) => {
                const { data: userData, error: userError } = await supabase
                    .from('USER')
                    .select('username')
                    .eq('username', record.userId)
                    .single();

                if (userError) {
                    console.error('Error fetching user data for record', record, userError);
                    return { ...record, username: 'Unknown' };
                }
                return { ...record, username: userData.username };
            })
        );

        updatedData.sort((a, b) => b.totalDistance - a.totalDistance);

        setLeaderboardData(updatedData || []);
        setLoading(false);
    }, [selectedTab]);

    useEffect(() => {
        fetchLeaderboard();
    }, [selectedTab, fetchLeaderboard]);

    const renderItem = ({ item, index }: { item: any; index: number }) => (
        <View style={styles.leaderboardItem}>
            <Text style={styles.leaderboardRank}>{index + 1}.</Text>
            <Text style={styles.leaderboardUsername}>{item.username || 'Unknown'}</Text>
            <Text style={styles.leaderboardScore}>{item.totalDistance.toFixed(1)} km</Text>
        </View>
    );

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Leaderboard</Text>
            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'all' && styles.activeTab]}
                    onPress={() => setSelectedTab('all')}
                >
                    <Text style={styles.tabText}>All Time</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'month' && styles.activeTab]}
                    onPress={() => setSelectedTab('month')}
                >
                    <Text style={styles.tabText}>Month</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'week' && styles.activeTab]}
                    onPress={() => setSelectedTab('week')}
                >
                    <Text style={styles.tabText}>Week</Text>
                </TouchableOpacity>
            </View>
            {loading ? (
                <ActivityIndicator size="large" />
            ) : (
                <FlatList
                    data={leaderboardData}
                    keyExtractor={(item) => (item.id ? item.id.toString() : Math.random().toString())}
                    renderItem={renderItem}
                    ListHeaderComponent={() => (
                        <View style={styles.leaderboardItem}>
                            <Text style={styles.leaderboardRankHeader}>Rank</Text>
                            <Text style={styles.leaderboardUsernameHeader}>Username</Text>
                            <Text style={styles.leaderboardScoreHeader}>Distance</Text>
                        </View>
                    )}
                />
            )}
        </View>
    );
};

export default LeaderboardScreen;

import GlobalStyles from '../../assets/styles';
const { height } = Dimensions.get('window');


const styles = StyleSheet.create({
    container: {
        ...GlobalStyles.container,
        backgroundColor: GlobalStyles.colors.background,
        padding: 20,
    },
    title: {
        ...GlobalStyles.title,
        color: GlobalStyles.colors.primary,
        textAlign: 'center',
        marginBottom: 20,
        marginTop: height * 0.1,
    },
    tabContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginBottom: 20,
    },
    tab: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        backgroundColor: GlobalStyles.colors.secondary,
    },
    activeTab: {
        backgroundColor: GlobalStyles.colors.primary,
    },
    tabText: {
        color: GlobalStyles.colors.text,
        fontWeight: 'bold',
    },
    leaderboardItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: GlobalStyles.colors.border,
        width: '100%',
    },
    leaderboardRank: {
        width: 40,
        textAlign: 'center',
        fontWeight: 'bold',
        //color: GlobalStyles.colors.primary,
    },
    leaderboardRankHeader: {
        fontSize: 20,
        textAlign: 'left',
        fontWeight: 'bold',
        color: GlobalStyles.colors.primary,
    },
    leaderboardUsername: {
        fontSize: 16,
        //color: GlobalStyles.colors.primary,
        textAlign: 'left',
        paddingHorizontal: 10,
        paddingRight: 45,
    },
    leaderboardUsernameHeader: {
        fontSize: 20,
        textAlign: 'left',
        fontWeight: 'bold',
        color: GlobalStyles.colors.primary,
        paddingRight: 45,
    },
    leaderboardScore: {
        width: 90,
        textAlign: 'left',
        fontSize: 16,
        //color: GlobalStyles.colors.primary,

    },
    leaderboardScoreHeader: {
        width: 90,
        fontSize: 20,
        textAlign: 'left',
        fontWeight: 'bold',
        color: GlobalStyles.colors.primary,
    },
    buttonContainer: {
        ...GlobalStyles.buttonContainer,
    },
    button: {
        ...GlobalStyles.button,
    },
    buttonText: {
        ...GlobalStyles.buttonText,
    },
});
