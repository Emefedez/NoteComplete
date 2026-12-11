import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, BackHandler, StyleSheet, Text, View, Pressable, useColorScheme, Linking, Platform, PermissionsAndroid} from 'react-native';
import {SafeAreaProvider, SafeAreaView, initialWindowMetrics} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import Constants from 'expo-constants';
import {requireNativeModule, requireOptionalNativeModule} from 'expo';
import {WebView} from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { getDocumentAsync } from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import {mobileDriveToken} from './drive-auth.mjs';
import {IncomingFiles} from './incoming-files.mjs';
import {readerURL, exportRequest, shareRequest, allowsNavigation} from './connection.mjs';
const files = requireOptionalNativeModule('ReaderServer');

async function readIncoming(uri, bundled) {
 if(!files?.stage)return FileSystem.readAsStringAsync(uri,{encoding:FileSystem.EncodingType.Base64});
 const token=await files.stage(uri);
 if(bundled)return {url:`/incoming/${token}`,token};
 try{return await FileSystem.readAsStringAsync(`${FileSystem.cacheDirectory}incoming/${token}`,{encoding:FileSystem.EncodingType.Base64});}
 finally{files.release(token);}
}
const appInfo = bundledReader => `window.notecompleteApp=${JSON.stringify({ platform: Platform.OS, bundledReader, version: Constants.expoConfig?.version || Constants.nativeApplicationVersion || '', canQueueUpdate: !!files?.queueUpdate && Platform.Version >= 29, canShareQr: !!files?.shareFile, canMicPermission: true, canBluetooth: true, canBridge: true, canDriveWrite: true, canNativePencil: Platform.OS === 'ios', canIdleDisplayLink: Platform.OS === 'ios' && !!files?.setReaderIdle })};document.documentElement?.classList.add('nc-native-app');true;`;
export default function App() {
 const web = useRef(null), sharing = useRef(false), picking = useRef(false), incoming = useRef(null), driveSession = useRef({generation:0,busy:false});
 const [reloading, setReloading] = useState(false);
 const [notice, setNotice] = useState('');
 const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
 const dark = useColorScheme() === 'dark';
 const background = dark ? '#1c2839' : '#f1f5f9', ink = dark ? '#e8eef8' : '#202d40';
 const bundled = (Platform.OS === 'android' || Platform.OS === 'ios') && Constants.appOwnership !== 'expo' && !process.env.EXPO_PUBLIC_READER_URL;
 const [localReader, setLocalReader] = useState(null);
 useEffect(() => {
  if (!bundled) return;
  let active = true;
  const mod = requireNativeModule('ReaderServer');
  mod.start().then(value => {
    if (active) setLocalReader({uri:value, attempt});
    if (typeof mod.checkOtaUpdate === 'function') {
      mod.checkOtaUpdate().then(res => {
        if (active && res?.updated) {
          setNotice(`NoteComplete update ready. Tap Reload to apply.`);
        }
      }).catch(() => {});
    }
  }).catch(e => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [bundled, attempt]);
 let uri, configError;
 try { uri = bundled ? localReader?.uri : readerURL(process.env.EXPO_PUBLIC_READER_URL, Constants.expoConfig?.hostUri, Constants.expoConfig?.extra?.readerPort); }
 catch (e) { configError = e.message; }
 if(!incoming.current)incoming.current=new IncomingFiles({read:uri=>readIncoming(uri,bundled),release:file=>{if(file.data?.token)files?.release?.(file.data.token);},post:message=>web.current?.postMessage(JSON.stringify(message)),error:e=>setNotice('Could not open that file: '+e.message),describe:files?.describe?uri=>files.describe(uri):null});
 useEffect(()=>{
  // The Android module handles both cold launches and new VIEW intents on an existing activity.
  const nativeIntents=Platform.OS==='android' && files?.takeShared;
  const subscription=nativeIntents?null:Linking.addEventListener('url',event=>incoming.current.open(event.url));
  if(!nativeIntents)Linking.getInitialURL().then(url=>incoming.current.open(url)).catch(e=>setError(e.message));
  let shared, pencilSub;try{shared=files?.addListener?.('onShared',event=>{for(const u of event?.uris||[])incoming.current.open(u);});for(const u of files?.takeShared?.()||[])incoming.current.open(u);pencilSub=files?.addListener?.('onPencilAction',event=>{web.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('notecomplete:pencil-action',{detail:${JSON.stringify(event||{})}}));true;`);});}catch(e){setNotice('Could not open the shared file: '+e.message);}
  const backSub = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', () => {
    web.current?.postMessage(JSON.stringify({ type: 'notecomplete-back' }));
    return true;
  }) : null;
  const appSub = AppState.addEventListener('change', (nextState) => {
    if (nextState === 'background' || nextState === 'inactive') {
      web.current?.postMessage(JSON.stringify({ type: 'notecomplete-app-background' }));
    }
  });
  return()=>{subscription?.remove();shared?.remove();pencilSub?.remove();backSub?.remove();appSub?.remove();};},[]);
 const reply = result => web.current?.postMessage(JSON.stringify({type:'noteful-export-result', ...result}));
 async function onMessage(event) {
  let request;
  try {
   if(!allowsNavigation(event.nativeEvent.url,uri)||event.nativeEvent.url==='about:blank')return;
   const message=JSON.parse(event.nativeEvent.data);
   if (message.type === 'notecomplete-reader-reload' && bundled && reloading) {
    setReloading(false);
    if (message.error) setNotice(message.error + ' Tap Reload to try again.');
    else { setNotice(''); setAttempt(a=>a+1); }
    return;
   }
   if(message.type==='notecomplete-reader-idle' && typeof message.idle==='boolean'){
    await files?.setReaderIdle?.(message.idle);
    return;
   }
   if(message.type==='notecomplete-update-downloads'){
    await Linking.sendIntent('android.intent.action.VIEW_DOWNLOADS');
    return;
   }
   if(message.type==='notecomplete-update-queue' && Number.isSafeInteger(message.id)){
    let state;
    try { state=await files.queueUpdate(message.tag); } catch { state='unavailable'; }
    web.current?.postMessage(JSON.stringify({type:'notecomplete-update-result',id:message.id,state}));
    return;
   }
   if(message.type==='notecomplete-drive-cancel' || message.type==='notecomplete-drive-disconnect') {
    driveSession.current.generation++;
    if(message.type==='notecomplete-drive-disconnect' && Constants.appOwnership!=='expo' && !driveSession.current.busy) {
     const {GoogleSignin}=require('@react-native-google-signin/google-signin');
     await GoogleSignin.signOut();
    }
    return;
   }
   if(message.type==='notecomplete-drive-auth') {
    if(!Number.isSafeInteger(message.id))return;
    const auth=driveSession.current, generation=auth.generation;
    const send=result=>{if(auth.generation===generation)web.current?.postMessage(JSON.stringify({type:'notecomplete-drive-auth-result',id:message.id,...result}));};
    if(auth.busy){send({error:'Finish the current Google sign-in first.'});return;}
    auth.busy=true;
    try {
     if(Constants.appOwnership==='expo')throw Error('Google sign-in requires an installed NoteComplete build; Expo Go does not include the native sign-in module.');
     const {GoogleSignin}=require('@react-native-google-signin/google-signin');
     const token=await mobileDriveToken(GoogleSignin,{webClientId:process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,silent:Boolean(message.silent),write:Boolean(message.write),clearToken:typeof message.clearToken==='string'?message.clearToken:''});
     if(auth.generation===generation)send({token});
    }catch(error){send({error:error.message || 'Google sign-in failed. Check the OAuth app and signing certificate configuration.'});}
    finally{auth.busy=false;}
    return;
   }
   if(message.type==='noteful-ready'){incoming.current.setReady(true);return;}
   if(message.type==='noteful-import-result'){incoming.current.acknowledge(message.id);return;}
   if(message.type==='notecomplete-pick-file' && Platform.OS==='android'){
    if(picking.current)return;
    picking.current=true;
    try{
     const result=await getDocumentAsync({type:'*/*',copyToCacheDirectory:!files?.stage});
     if(!result.canceled){
      const file=result.assets[0];
      if(file)incoming.current.open(file.uri,{name:file.name,origin:'File picker'});
     }
    }catch(error){setNotice('Could not open that file: '+error.message);}
    finally{picking.current=false;}
    return;
   }
   if(message.type==='notecomplete-camera-permission'&&Number.isSafeInteger(message.id)){
    let granted=Platform.OS!=='android';
    if(!granted){
     const res=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA,{
      title:'Camera permission',
      message:'NoteComplete needs camera access to scan QR codes.',
      buttonPositive:'Allow',
      buttonNegative:'Cancel',
     });
     granted=res===PermissionsAndroid.RESULTS.GRANTED;
    }
    web.current?.postMessage(JSON.stringify({type:'notecomplete-camera-permission-result',id:message.id,granted}));
    return;
   }
   if(message.type==='notecomplete-mic-permission'&&Number.isSafeInteger(message.id)){
    let granted=Platform.OS!=='android';
    if(!granted){
     const res=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,{
      title:'Microphone permission',
      message:'NoteComplete needs microphone access to record audio synced with your notes.',
      buttonPositive:'Allow',
      buttonNegative:'Cancel',
     });
     granted=res===PermissionsAndroid.RESULTS.GRANTED;
    }
    web.current?.postMessage(JSON.stringify({type:'notecomplete-mic-permission-result',id:message.id,granted}));
    return;
   }
   if(message.type==='notecomplete-bluetooth-permission'&&Number.isSafeInteger(message.id)){
    let granted=Platform.OS!=='android';
    if(!granted){
     const perms=Platform.Version>=31
      ?[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
      :[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
     const res=await PermissionsAndroid.requestMultiple(perms);
     granted=Object.values(res).every(v=>v===PermissionsAndroid.RESULTS.GRANTED);
    }
    web.current?.postMessage(JSON.stringify({type:'notecomplete-bluetooth-permission-result',id:message.id,granted}));
    return;
   }
   if(message.type==='notecomplete-bridge-probe'&&Number.isSafeInteger(message.id)){
    const target=typeof message.url==='string'&&/^https?:\/\//.test(message.url)?message.url:'http://127.0.0.1:41239';
    try{
     const r=await fetch(`${target.replace(/\/+$/,'')}/health`);
     const data=r.ok?await r.json():null;
     web.current?.postMessage(JSON.stringify({type:'notecomplete-bridge-probe-result',id:message.id,ok:Boolean(data?.ok),url:target,info:data}));
    }catch(e){
     web.current?.postMessage(JSON.stringify({type:'notecomplete-bridge-probe-result',id:message.id,ok:false,url:target,error:e.message}));
    }
    return;
   }
   if(typeof message.type==='string'&&message.type.startsWith('notecomplete-share-')||message.type==='notecomplete-unshare'){
    let req;
    const replyShare=payload=>web.current?.postMessage(JSON.stringify({type:'notecomplete-share-result',...payload}));
    try{
     req=shareRequest(message,event.nativeEvent.url,uri);
     if(!files?.shareFile)throw Error('Local note QR sharing is not available in this build.');
     if(req.type==='notecomplete-share-file'){
      const dir=`${FileSystem.cacheDirectory}share-${Date.now()}-${req.id}/`;
      await FileSystem.makeDirectoryAsync(dir,{intermediates:true});
      const fileUri=dir+req.name;
      await FileSystem.writeAsStringAsync(fileUri,req.base64,{encoding:FileSystem.EncodingType.Base64});
      const result=await files.shareFile(fileUri.replace(/^file:\/\//,''),req.name,req.mime);
      replyShare({id:req.id,result});
     }else if(req.type==='notecomplete-share-links'){
      replyShare({id:req.id,result:await files.shareLinks(req.shareId,null)});
     }else if(req.type==='notecomplete-share-address'){
      await files.shareLinks('',req.address).catch(()=>{});
      replyShare({id:req.id,result:true});
     }else if(req.type==='notecomplete-unshare'){
      replyShare({id:req.id,result:await files.unshareFile(req.shareId)});
     }
    }catch(e){
     if(req)replyShare({id:req.id,error:e.message});
    }
    return;
   }
   request = exportRequest(message, event.nativeEvent.url, uri);
   if (sharing.current) throw Error('Finish saving the previous file first.');
   sharing.current = true;
   try {
    if (!await Sharing.isAvailableAsync()) throw Error('File sharing is not available.');
    const directory = `${FileSystem.cacheDirectory}noteful-${Date.now()}-${request.id}/`;
    await FileSystem.makeDirectoryAsync(directory, {intermediates:true});
    const file = directory + request.name;
    await FileSystem.writeAsStringAsync(file, request.base64, {encoding:FileSystem.EncodingType.Base64});
    await Sharing.shareAsync(file, {mimeType:request.mime || 'application/octet-stream', dialogTitle:'Save a copy'});
    reply({id:request.id});
   } finally { sharing.current = false; }
  } catch (e) { if (request) reply({id:request.id,error:e.message}); }
 }
 function reloadReader() {
  setReloading(true);
  web.current?.injectJavaScript(`
   (async () => {
    try {
     await window.notecompleteTabHost.saveForReload();
     const registrations = await navigator.serviceWorker?.getRegistrations() || [];
     await Promise.all(registrations.map(registration => registration.unregister()));
     window.ReactNativeWebView.postMessage(JSON.stringify({type:'notecomplete-reader-reload'}));
    } catch (error) {
     window.ReactNativeWebView.postMessage(JSON.stringify({type:'notecomplete-reader-reload',error:error.message}));
    }
   })();true;
  `);
 }
 return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeAreaView edges={Platform.OS === 'ios' ? [] : ['top', 'bottom', 'left', 'right']} style={[styles.root,{backgroundColor:background}]}>
  <StatusBar hidden={Platform.OS === 'ios'} style={dark ? 'light' : 'dark'}/>
  {notice ? <View style={styles.notice}><Text style={{color:ink,flex:1}}>{notice}</Text>{notice.includes('Reload') ? <Pressable accessibilityRole="button" disabled={reloading} onPress={reloadReader} style={{padding:12}}><Text style={{color:'#438ee3',fontWeight:'600'}}>Reload</Text></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Dismiss notice" onPress={()=>setNotice('')} style={{padding:12}}><Text style={{color:ink}}>Dismiss</Text></Pressable></View> : null}
  {error || configError ? <View style={styles.message}>
   <Text style={[styles.title,{color:ink}]}>Your notebook is within reach.</Text>
   <Text style={[styles.description,{color:ink}]}>{bundled ? 'The bundled reader could not start. Try opening it again.' : 'Keep your computer and phone on the same Wi-Fi, with the reader running on your computer.'}</Text>
   <Text selectable style={[styles.detail,{color:ink}]}>{error || configError}</Text>
   <Pressable accessibilityRole="button" style={styles.retry} onPress={()=>{setError('');setAttempt(attempt+1);}}><Text style={styles.retryText}>Reconnect</Text></Pressable>
  </View> : !uri ? <View style={styles.loading}><ActivityIndicator size="large" color="#438ee3"/></View> : <WebView key={localReader?.attempt ?? attempt} ref={web} source={{uri}} style={{flex:1,backgroundColor:background}}
   originWhitelist={[new URL(uri).origin]} onShouldStartLoadWithRequest={request=>{if(allowsNavigation(request.url,uri))return true;if(/^https?:\/\//.test(request.url))Linking.openURL(request.url).catch(()=>{});return false;}}
   onLoadStart={()=>{incoming.current.setReady(false);driveSession.current.generation++;files?.setReaderIdle?.(false)?.catch(()=>{});}} onMessage={onMessage} onError={event=>setError(event.nativeEvent.description)} onHttpError={event=>setError(`Could not open the reader (${event.nativeEvent.statusCode}).`)}
   startInLoadingState renderLoading={()=> <View style={[styles.loading,{backgroundColor:background}]}><ActivityIndicator size="large" color="#438ee3"/><Text style={[styles.description,{color:ink}]}>Preparing your workspace…</Text></View>}
   automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
   allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
   scrollEnabled={false} bounces={false} allowsBackForwardNavigationGestures={false} allowsLinkPreview={false}
   hideKeyboardAccessoryView={true} cacheEnabled={true}
   setSupportMultipleWindows={false} javaScriptEnabled domStorageEnabled textZoom={100}
   injectedJavaScriptBeforeContentLoaded={appInfo(bundled)}
  />}
 </SafeAreaView></SafeAreaProvider>;
}
const styles = StyleSheet.create({
 notice:{padding:12,flexDirection:'row',alignItems:'center',gap:8},
 root:{flex:1}, loading:{...StyleSheet.absoluteFillObject,alignItems:'center',justifyContent:'center',gap:20},
 message:{flex:1,justifyContent:'center',padding:32,gap:20}, title:{fontSize:30,fontWeight:'600',letterSpacing:-1},
 description:{fontSize:16,lineHeight:25,opacity:.8},detail:{fontSize:12,lineHeight:18,opacity:.65},
 retry:{alignSelf:'flex-start',paddingHorizontal:24,paddingVertical:14,backgroundColor:'#1765ce',borderRadius:16},retryText:{color:'white',fontSize:16,fontWeight:'600'},
});
