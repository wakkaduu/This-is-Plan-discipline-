import { createClient } from '@supabase/supabase-js';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView,
  Platform, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';

const SUPABASE_URL = 'https://ntfdbgjf dvmkruiawrsz.supabase.co'; 
const SUPABASE_ANON_KEY = 'sb_publishable_TZluHuh5FpBar7mpDrHcAA_A9llarKh'; 
const cleanedUrl = SUPABASE_URL.replace(/\s/g, '').replace(/\/$/, "");
const supabase = createClient(cleanedUrl, SUPABASE_ANON_KEY.trim());

export default function App() {
  const [loading, setLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  
  const [timerSeconds, setTimerSeconds] = useState(1500); 
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [task, setTask] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Easy');
  const [taskList, setTaskList] = useState<any[]>([]);
  const [userProfile, setUserProfile] = useState({ total_xp: 0, level: 1 });
  const [currentTime, setCurrentTime] = useState(new Date());

  // Update current time every minute to refresh UI "Done" buttons
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setIsLoggedIn(!!session);
      if (session) fetchUserData();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsLoggedIn(!!session);
      if (session) fetchUserData();
    });

    const profileSub = supabase.channel('profile-sync').on('postgres_changes', { 
      event: 'UPDATE', schema: 'public', table: 'profiles' 
    }, (payload) => {
      setUserProfile({ total_xp: payload.new.total_xp, level: Math.floor(payload.new.total_xp / 100) + 1 });
    }).subscribe();

    const taskSub = supabase.channel('task-sync').on('postgres_changes', { 
      event: '*', schema: 'public', table: 'tasks' 
    }, () => fetchTasks()).subscribe();

    return () => {
      subscription.unsubscribe();
      supabase.removeChannel(profileSub);
      supabase.removeChannel(taskSub);
    };
  }, []);

  const fetchUserData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: profile } = await supabase.from('profiles').select('*').single();
    if (profile) {
      setUserProfile({ total_xp: profile.total_xp, level: Math.floor(profile.total_xp / 100) + 1 });
    }
    fetchTasks();
  };

  const fetchTasks = async () => {
    const { data } = await supabase.from('tasks').select('*').order('created_at', { ascending: false });
    if (data) setTaskList(data);
  };

  const toggleTask = async (item: any, isReady: boolean) => {
    if (!isReady && !item.done) {
      Alert.alert("Too Early", "You cannot finish this mission yet. Wait for the scheduled time!");
      return;
    }
    setLoading(true);
    await supabase.from('tasks').update({ done: !item.done }).eq('id', item.id);
    setLoading(false);
  };

  const handleAddTask = async (hasDeadline = false) => {
    if (task.trim().length === 0) return;
    const { data: { user } } = await supabase.auth.getUser();
    const dueTime = hasDeadline ? new Date(Date.now() + 3600000).toISOString() : null;

    await supabase.from('tasks').insert([{ 
      text: task, difficulty, user_id: user?.id, done: false, due_time: dueTime 
    }]);
    setTask('');
  };

  const handleAuth = async () => {
    setLoading(true);
    const { error } = isSignUp 
      ? await supabase.auth.signUp({ email: email.trim(), password })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) Alert.alert("Denied", error.message);
    setLoading(false);
  };

  if (!isLoggedIn) {
    return (
      <View style={styles.authContainer}>
        <Text style={styles.authTitle}>HabitQuest</Text>
        <View style={styles.authCard}>
          <TextInput style={styles.authInput} placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" placeholderTextColor="#94A3B8" />
          <TextInput style={styles.authInput} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} placeholderTextColor="#94A3B8" />
          <TouchableOpacity style={styles.authBtn} onPress={handleAuth} disabled={loading}>
            {loading ? <ActivityIndicator color="#0F172A" /> : <Text style={styles.authBtnText}>{isSignUp ? 'Sign Up' : 'Login'}</Text>}
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => setIsSignUp(!isSignUp)} style={styles.switchContainer}>
          <Text style={styles.switchText}>{isSignUp ? "Joined already? " : "New hero? "} <Text style={styles.switchLink}>{isSignUp ? "Login" : "Sign up"}</Text></Text>
        </TouchableOpacity>
      </View>
    );
  }

  const progress = userProfile.total_xp % 100;

  return (
    <View style={styles.container}>
      <View style={styles.hud}>
        <View style={styles.xpInfo}>
          <Text style={styles.levelLabel}>LVL {userProfile.level}</Text>
          <View style={styles.progressBarBg}><View style={[styles.progressBarFill, { width: `${progress}%` }]} /></View>
        </View>
        <TouchableOpacity style={[styles.timerPill, isTimerRunning && styles.timerActive]} onPress={() => setIsTimerRunning(!isTimerRunning)}>
          <Text style={styles.timerClock}>{Math.floor(timerSeconds/60)}:{timerSeconds%60 < 10 ? '0' : ''}{timerSeconds%60}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => supabase.auth.signOut()} style={styles.exitContainer}><Text style={styles.exitText}>Exit</Text></TouchableOpacity>
      </View>

      <View style={styles.diffRow}>
        {(['Easy', 'Medium', 'Hard'] as const).map((d) => (
          <TouchableOpacity key={d} onPress={() => setDifficulty(d)} style={[styles.diffBtn, difficulty === d && styles.diffBtnActive]}>
            <Text style={[styles.diffBtnText, difficulty === d && styles.diffBtnTextActive]}>{d}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={taskList}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 150 }}
        renderItem={({ item }) => {
          const dueTime = item.due_time ? new Date(item.due_time) : null;
          // MISSION IS READY if it's within 10 minutes of due time OR it's already past due
          const isReady = !dueTime || (currentTime.getTime() >= (dueTime.getTime() - 600000));
          const isOverdue = !item.done && dueTime && currentTime > dueTime;

          return (
            <TouchableOpacity 
              style={[styles.taskCard, item.done && styles.taskCardDone, isOverdue && styles.taskOverdue]} 
              onPress={() => toggleTask(item, isReady)}
            >
              <View style={styles.taskLeft}>
                  <Text style={styles.checkIcon}>
                    {item.done ? '🌟' : isOverdue ? '⚠️' : isReady ? '⭕' : '🔒'}
                  </Text>
                  <View>
                    <Text style={[styles.taskText, item.done && styles.taskTextDone, !isReady && !item.done && styles.textLocked]}>
                        {item.text}
                    </Text>
                    {dueTime && !item.done && (
                        <Text style={styles.dueLabel}>
                            {isReady ? "Window Open" : `Unlocks: ${dueTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`}
                        </Text>
                    )}
                  </View>
              </View>
              <Text style={styles.diffBadge}>{item.difficulty}</Text>
            </TouchableOpacity>
          );
        }}
      />

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.inputArea}>
        <View style={styles.inputContainer}>
          <TextInput style={styles.input} placeholder="Start mission..." placeholderTextColor="#94A3B8" value={task} onChangeText={setTask} />
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.addBtn} onPress={() => handleAddTask(false)}><Text style={styles.addBtnText}>+</Text></TouchableOpacity>
            <TouchableOpacity style={styles.timeBtn} onPress={() => handleAddTask(true)}><Text style={styles.timeBtnText}>⏰</Text></TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  authContainer: { flex: 1, backgroundColor: '#0F172A', justifyContent: 'center', padding: 30 },
  authTitle: { color: '#38BDF8', fontSize: 42, fontWeight: '900', textAlign: 'center', marginBottom: 40 },
  authCard: { backgroundColor: '#1E293B', padding: 25, borderRadius: 24, borderWidth: 1, borderColor: '#334155' },
  authInput: { backgroundColor: '#0F172A', padding: 16, borderRadius: 12, color: '#FFF', marginBottom: 16 },
  authBtn: { backgroundColor: '#38BDF8', padding: 18, borderRadius: 12, alignItems: 'center' },
  authBtnText: { color: '#0F172A', fontWeight: 'bold' },
  switchContainer: { marginTop: 30, alignItems: 'center' },
  switchText: { color: '#94A3B8' },
  switchLink: { color: '#38BDF8', fontWeight: 'bold' },
  container: { flex: 1, backgroundColor: '#0F172A', paddingHorizontal: 20 },
  hud: { paddingTop: 60, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  xpInfo: { flex: 1 },
  levelLabel: { color: '#38BDF8', fontWeight: '900', fontSize: 20 },
  progressBarBg: { width: 90, height: 8, backgroundColor: '#1E293B', borderRadius: 4, marginTop: 6 },
  progressBarFill: { height: '100%', backgroundColor: '#38BDF8', borderRadius: 4 },
  timerPill: { backgroundColor: '#1E293B', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 25, borderWidth: 1, borderColor: '#334155' },
  timerActive: { borderColor: '#F87171', backgroundColor: '#451a1a' },
  timerClock: { color: '#FFF', fontWeight: 'bold', fontSize: 18 },
  exitContainer: { flex: 1, alignItems: 'flex-end' },
  exitText: { color: '#EF4444', fontWeight: 'bold', fontSize: 16 },
  diffRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 25 },
  diffBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12, marginHorizontal: 4, backgroundColor: '#1E293B' },
  diffBtnActive: { backgroundColor: '#38BDF8' },
  diffBtnText: { color: '#94A3B8', fontWeight: 'bold', fontSize: 13 },
  diffBtnTextActive: { color: '#0F172A' },
  taskCard: { backgroundColor: '#1E293B', padding: 20, borderRadius: 20, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  taskCardDone: { opacity: 0.5, borderColor: '#38BDF8' },
  taskOverdue: { borderColor: '#EF4444', borderWidth: 1.5, backgroundColor: '#2d1a1a' },
  taskLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  checkIcon: { fontSize: 22, marginRight: 15 },
  taskText: { color: '#FFF', fontSize: 16, fontWeight: '500' },
  taskTextDone: { textDecorationLine: 'line-through' },
  textLocked: { color: '#475569' },
  dueLabel: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  diffBadge: { color: '#64748B', fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  inputArea: { position: 'absolute', bottom: 40, left: 20, right: 20 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E293B', borderRadius: 18, paddingRight: 10 },
  input: { flex: 1, color: '#FFF', paddingHorizontal: 20, height: 60 },
  buttonRow: { flexDirection: 'row' },
  addBtn: { width: 45, height: 45, backgroundColor: '#38BDF8', borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 5 },
  timeBtn: { width: 45, height: 45, backgroundColor: '#1E293B', borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  addBtnText: { color: '#0F172A', fontSize: 24, fontWeight: 'bold' },
  timeBtnText: { fontSize: 18 }
});