import 'dart:async';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'push_notification_service.dart';

final GlobalKey<NavigatorState> appNavigatorKey = GlobalKey<NavigatorState>();

const apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:3000/api/v1');

void main() => runApp(const GalaxyParivarApp());

class GalaxyParivarApp extends StatelessWidget {
  const GalaxyParivarApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    navigatorKey: appNavigatorKey,
    title: 'Galaxy Parivar', debugShowCheckedModeBanner: false,
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF3157A4)), useMaterial3: true, scaffoldBackgroundColor: const Color(0xFFF5F7FB)),
    home: const SessionGate(),
  );
}

class ApiClient {
  ApiClient(this.storage) {
    dio = Dio(BaseOptions(baseUrl: apiBaseUrl, connectTimeout: const Duration(seconds: 15), receiveTimeout: const Duration(seconds: 20)));
    dio.interceptors.add(InterceptorsWrapper(onRequest: (o, h) async {
      final token = await storage.read(key: 'accessToken');
      if (token != null) o.headers['Authorization'] = 'Bearer ' + token;
      h.next(o);
    }));
  }
  final FlutterSecureStorage storage;
  late final Dio dio;
  Future<Map<String,dynamic>> login(String mobile, String password) async {
    final r = await dio.post('/auth/login', data: {'mobileNumber': mobile.trim(), 'password': password});
    final data = Map<String,dynamic>.from(r.data as Map);
    final token = data['accessToken']?.toString();
    if (token == null || token.isEmpty) throw const FormatException('Login response did not contain accessToken');
    await storage.write(key: 'accessToken', value: token);
    final user = Map<String,dynamic>.from(data['user'] as Map? ?? {});
    final roles = (user['roles'] as List? ?? []).map((e)=>e.toString()).toList();
    await storage.write(key:'userRoles', value:roles.join(','));
    return user;
  }
  Future<dynamic> get(String path) async => (await dio.get(path)).data;
  Future<dynamic> post(String path, Map<String,dynamic> body) async => (await dio.post(path, data: body)).data;
  Future<dynamic> patch(String path, Map<String,dynamic> body) async => (await dio.patch(path, data: body)).data;
  Future<List<int>> getVisitorPhoto(String societyId,String visitorId,String photoType) async {
    final r=await dio.get<List<int>>('/societies/'+societyId+'/security/visitors/'+visitorId+'/photos/'+photoType,options:Options(responseType:ResponseType.bytes));
    return r.data??<int>[];
  }
  Future<Map<String,dynamic>> verifyVisitorQr(String societyId,String visitorId,String token,XFile entryPhoto) async {
    final form=FormData.fromMap({
      'token':token,
      'photo':await MultipartFile.fromFile(entryPhoto.path,filename:entryPhoto.name),
    });
    final response=await dio.post('/societies/'+societyId+'/security/visitors/'+visitorId+'/qr-check-in',data:form,options:Options(contentType:'multipart/form-data'));
    return Map<String,dynamic>.from(response.data as Map);
  }
  Future<void> uploadVisitorPhoto(String societyId,String visitorId,String photoType,XFile photo) async {
    final form=FormData.fromMap({'photo':await MultipartFile.fromFile(photo.path,filename:photo.name)});
    await dio.post('/societies/'+societyId+'/security/visitors/'+visitorId+'/photos/'+photoType,data:form,options:Options(contentType:'multipart/form-data'));
  }
  Future<void> unregisterPushDevice(String societyId, String token) async {
    await dio.delete('/societies/' + societyId + '/push-devices', data: {'token': token});
  }
  Future<void> registerPushDevice(String societyId, String token, String platform) async {
    await post('/societies/' + societyId + '/push-devices', {'token': token, 'platform': platform});
  }
  Future<void> logout() => storage.delete(key: 'accessToken');
  String error(Object e) {
    if (e is DioException) {
      final body = e.response?.data;
      if (body is Map && body['message'] != null) {
        final m = body['message']; return m is List ? m.join(', ') : m.toString();
      }
      if (e.type == DioExceptionType.connectionError || e.type == DioExceptionType.connectionTimeout) return 'API शी कनेक्शन होत नाही. Server आणि API URL तपासा.';
      return 'Request पूर्ण झाली नाही (' + (e.response?.statusCode?.toString() ?? 'network') + ').';
    }
    return e.toString();
  }
}

Future<void> _openVisitorFromPush(ApiClient api,String societyId,String entityType,String entityId) async {
  if(entityType!='society_visitor') return;
  final roles=await api.storage.read(key:'userRoles')??'';
  final navigator=appNavigatorKey.currentState;
  if(navigator==null) return;
  if(roles.split(',').contains('security_guard')) {
    navigator.push(MaterialPageRoute(builder:(_)=>Scaffold(
      appBar:AppBar(title:const Text('Gate Security')),
      body:GateVisitorPage(api:api,societyId:societyId),
    )));
  } else {
    navigator.push(MaterialPageRoute(builder:(_)=>OwnerVisitorApprovalsPage(api:api,societyId:societyId,focusVisitorId:entityId)));
  }
}

class SessionGate extends StatefulWidget {
  const SessionGate({super.key});
  @override State<SessionGate> createState() => _SessionGateState();
}
class _SessionGateState extends State<SessionGate> {
  final storage = const FlutterSecureStorage();
  late final ApiClient api;
  String? token; bool checking = true;
  @override void initState() { super.initState(); api = ApiClient(storage); restore(); }
  Future<void> restore() async {
    final t = await storage.read(key:'accessToken');
    final societyId = await storage.read(key:'societyId');
    if (t != null && t.isNotEmpty && societyId != null && societyId.isNotEmpty) {
      await PushNotificationService.instance.start(
        registerToken: (fcmToken, platform) => api.registerPushDevice(societyId, fcmToken, platform),
        onNotificationTap: (type,id) => _openVisitorFromPush(api,societyId,type,id),
      );
    }
    final roles = await storage.read(key:'userRoles') ?? '';
    if (!mounted) return;
    setState(() { token=t; checking=false; });
    if (roles.split(',').contains('security_guard')) { /* gate shell selected below */ }
  }
  @override Widget build(BuildContext context) {
    if (checking) return const Scaffold(body: Center(child:CircularProgressIndicator()));
    return token == null || token!.isEmpty
      ? LoginScreen(api:api,onLogin:() => setState(() => token='active'))
      : FutureBuilder<String?>(future:storage.read(key:'userRoles'),builder:(context,r){
        final roles=(r.data??'').split(',');
        if(r.connectionState!=ConnectionState.done)return const Scaffold(body:Center(child:CircularProgressIndicator()));
        if(roles.contains('security_guard'))return GateGuardShell(api:api,onLogout:() async {await PushNotificationService.instance.stop();await api.logout();await storage.delete(key:'userRoles');await storage.delete(key:'societyId');if(mounted)setState(()=>token=null);});
        return MemberShell(api:api,onLogout:() async {
        final societyId = await api.storage.read(key:'societyId');
        await PushNotificationService.instance.stop(
          unregisterToken: societyId == null ? null : (fcmToken) => api.unregisterPushDevice(societyId, fcmToken),
        );
        await api.logout();
        await api.storage.delete(key:'userRoles'); await api.storage.delete(key:'societyId');
        if (mounted) setState(() => token=null);
      });
      });
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key,required this.api,required this.onLogin});
  final ApiClient api; final VoidCallback onLogin;
  @override State<LoginScreen> createState()=>_LoginScreenState();
}
class _LoginScreenState extends State<LoginScreen> {
  final mobile=TextEditingController(), password=TextEditingController(), society=TextEditingController();
  bool busy=false, obscure=true; String? errorText;
  @override void dispose(){mobile.dispose();password.dispose();society.dispose();super.dispose();}
  Future<void> submit() async {
    if(mobile.text.trim().isEmpty || password.text.isEmpty || society.text.trim().isEmpty){setState(()=>errorText='मोबाईल नंबर, पासवर्ड आणि Society ID भरा.');return;}
    setState(() { busy = true; errorText = null; });
    try { await widget.api.login(mobile.text,password.text); await widget.api.storage.write(key:'societyId',value:society.text.trim());
      await PushNotificationService.instance.start(
        registerToken: (token, platform) => widget.api.registerPushDevice(society.text.trim(), token, platform),
        onNotificationTap: (type,id) => _openVisitorFromPush(widget.api,society.text.trim(),type,id),
      );
      widget.onLogin(); }
    catch(e){setState(()=>errorText=widget.api.error(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(24),child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:440),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    const SizedBox(height:28),Container(height:76,width:76,decoration:BoxDecoration(color:const Color(0xFFE7EDFA),borderRadius:BorderRadius.circular(24)),child:const Icon(Icons.apartment_rounded,size:40,color:Color(0xFF3157A4))),
    const SizedBox(height:24),Text('Galaxy Parivar',style:Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight:FontWeight.w800)),
    const SizedBox(height:6),const Text('आपल्या सोसायटीशी जोडलेले रहा',style:TextStyle(color:Colors.black54)),const SizedBox(height:32),
    TextField(controller:mobile,keyboardType:TextInputType.phone,decoration:const InputDecoration(labelText:'मोबाईल नंबर',prefixIcon:Icon(Icons.phone_outlined),border:OutlineInputBorder())),
    const SizedBox(height:14),TextField(controller:password,obscureText:obscure,decoration:InputDecoration(labelText:'पासवर्ड',prefixIcon:const Icon(Icons.lock_outline),suffixIcon:IconButton(onPressed:()=>setState(()=>obscure=!obscure),icon:Icon(obscure?Icons.visibility_outlined:Icons.visibility_off_outlined)),border:const OutlineInputBorder())),
    const SizedBox(height:14),TextField(controller:society,decoration:const InputDecoration(labelText:'Society ID',helperText:'सोसायटी Admin कडून मिळालेला ID',prefixIcon:Icon(Icons.domain_outlined),border:OutlineInputBorder())),
    if(errorText!=null) ...[const SizedBox(height:12),Text(errorText!,style:const TextStyle(color:Colors.red))],
    const SizedBox(height:22),FilledButton(onPressed:busy?null:submit,style:FilledButton.styleFrom(padding:const EdgeInsets.symmetric(vertical:16)),child:busy?const SizedBox(height:20,width:20,child:CircularProgressIndicator(strokeWidth:2)):const Text('Login')),
    const SizedBox(height:18),const Text('सध्या मोबाईल नंबर + पासवर्ड Login उपलब्ध आहे. OTP साठी backend support पुढील टप्प्यात जोडला जाईल.',textAlign:TextAlign.center,style:TextStyle(fontSize:12,color:Colors.black54)),
  ]))))));
}

class GateGuardShell extends StatefulWidget {
  const GateGuardShell({super.key,required this.api,required this.onLogout});
  final ApiClient api; final VoidCallback onLogout;
  @override State<GateGuardShell> createState()=>_GateGuardShellState();
}
class _GateGuardShellState extends State<GateGuardShell> {
  String? societyId; bool loading=true; String? error;
  @override void initState(){super.initState();_loadSociety();}
  Future<void> _loadSociety() async {final id=await widget.api.storage.read(key:'societyId');if(!mounted)return;setState(() { societyId=id; loading=false; });}
  @override Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('Gate Security'),actions:[IconButton(onPressed:widget.onLogout,icon:const Icon(Icons.logout),tooltip:'Logout')]),
    body:loading?const Center(child:CircularProgressIndicator()):societyId==null?const Center(child:Text('Society ID उपलब्ध नाही')):DefaultTabController(length:2,child:Column(children:[const TabBar(tabs:[Tab(text:'Visitor Gate'),Tab(text:'My Duty / Handover')]),Expanded(child:TabBarView(children:[GateVisitorPage(api:widget.api,societyId:societyId!),GuardDutyPage(api:widget.api,societyId:societyId!)]))])),
  );
}


class GuardDutyPage extends StatefulWidget {
  const GuardDutyPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override State<GuardDutyPage> createState()=>_GuardDutyPageState();
}
class _GuardDutyPageState extends State<GuardDutyPage> {
  bool loading=true,busy=false; String error=''; List<dynamic> shifts=[],handovers=[];
  final note=TextEditingController(),recipient=TextEditingController();
  @override void initState(){super.initState();load();}
  @override void dispose(){note.dispose();recipient.dispose();super.dispose();}
  Future<void> load() async {
    setState(()=>loading=true);
    try {
      final s=await widget.api.get('/societies/'+widget.societyId+'/security/visitors/shifts/my');
      final h=await widget.api.get('/societies/'+widget.societyId+'/security/visitors/handovers/my');
      if(mounted)setState(() { shifts=s is List?s:[]; handovers=h is List?h:[]; error=''; });
    } catch(e) {if(mounted)setState(()=>error=widget.api.error(e));}
    finally {if(mounted)setState(()=>loading=false);}
  }
  Future<void> duty(String id,String action) async {
    setState(()=>busy=true);
    try {await widget.api.post('/societies/'+widget.societyId+'/security/visitors/shifts/'+id+'/'+action,{'note':note.text.trim()});note.clear();await load();}
    catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> handover(String id) async {
    if(recipient.text.trim().isEmpty||note.text.trim().isEmpty){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Receiving Guard User ID आणि handover note भरा.')));return;}
    setState(()=>busy=true);
    try {await widget.api.post('/societies/'+widget.societyId+'/security/visitors/shifts/'+id+'/handovers',{'toGuardUserId':recipient.text.trim(),'note':note.text.trim()});note.clear();await load();}
    catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>RefreshIndicator(onRefresh:load,child:ListView(padding:const EdgeInsets.all(14),children:[
    Text('My Security Duty',style:Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight:FontWeight.w800)),
    if(loading)const Center(child:Padding(padding:EdgeInsets.all(24),child:CircularProgressIndicator()))
    else if(error.isNotEmpty)Text(error)
    else if(shifts.isEmpty)const EmptyState(message:'तुमच्यासाठी shift schedule उपलब्ध नाही.'),
    ...shifts.map((x){final s=Map<String,dynamic>.from(x as Map);final id=s['id'].toString();final status=s['status']?.toString()??'scheduled';
      return Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Text(status.toUpperCase(),style:const TextStyle(fontWeight:FontWeight.bold,color:Color(0xFF3157A4))),
        Text('Start: '+(s['shiftStart']??'—').toString()),Text('End: '+(s['shiftEnd']??'—').toString()),
        TextField(controller:note,decoration:const InputDecoration(labelText:'Duty note (optional)')),
        const SizedBox(height:8),
        if(status=='scheduled')FilledButton.icon(onPressed:busy?null:()=>duty(id,'check-in'),icon:const Icon(Icons.login),label:const Text('Start Duty')),
        if(status=='active')FilledButton.icon(onPressed:busy?null:()=>duty(id,'check-out'),icon:const Icon(Icons.logout),label:const Text('End Duty')),
        if(status=='active'||status=='completed')...[
          TextField(controller:recipient,decoration:const InputDecoration(labelText:'Next Guard User ID')),
          OutlinedButton.icon(onPressed:busy?null:()=>handover(id),icon:const Icon(Icons.swap_horiz),label:const Text('Submit Duty Handover')),
        ],
      ])));
    }),
    const SizedBox(height:12),Text('Shift Handover History',style:Theme.of(context).textTheme.titleMedium),
    ...handovers.map((x){final h=Map<String,dynamic>.from(x as Map);return Card(child:ListTile(title:Text(h['fromGuardName']?.toString()??'Guard'),subtitle:Text(h['note']?.toString()??''),trailing:Text(h['acknowledgedAt']==null?'Pending':'Acknowledged')));}),
  ]));
}

class GateVisitorPage extends StatefulWidget {
  const GateVisitorPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override State<GateVisitorPage> createState()=>_GateVisitorPageState();
}
class _GateVisitorPageState extends State<GateVisitorPage> {
  bool loading=true,busy=false; String filter='pending',error=''; List<dynamic> rows=[]; Timer? _refreshTimer;
  final ImagePicker _picker=ImagePicker();
  Future<XFile?> _capturePhoto() async {try{return await _picker.pickImage(source:ImageSource.camera,imageQuality:78,maxWidth:1600);}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Camera उघडता आला नाही: '+e.toString())));return null;}}
  @override void initState(){super.initState();load();_refreshTimer=Timer.periodic(const Duration(seconds:8),(_)=>load(silent:true));}
  @override void dispose(){_refreshTimer?.cancel();super.dispose();}
  Future<void> load({bool silent=false}) async {if(!silent&&mounted)setState(()=>loading=true);try{final d=await widget.api.get('/societies/'+widget.societyId+'/security/visitors?status='+filter);if(mounted)setState(() { rows=d is List?d:[]; error=''; });}catch(e){if(mounted&&!silent)setState(()=>error=widget.api.error(e));}finally{if(mounted&&!silent)setState(()=>loading=false);}}
  Future<void> scanVisitorQr() async {
    String? scanned;
    bool handled=false;
    await showDialog(context:context,builder:(dialogContext)=>Dialog(child:SizedBox(width:360,height:420,child:Column(children:[
      const Padding(padding:EdgeInsets.all(12),child:Text('Visitor QR Scan',style:TextStyle(fontSize:18,fontWeight:FontWeight.bold))),
      Expanded(child:MobileScanner(onDetect:(capture){
        if(handled)return;
        final value=capture.barcodes.isNotEmpty?capture.barcodes.first.rawValue:null;
        if(value!=null&&value.isNotEmpty){handled=true;scanned=value;Navigator.pop(dialogContext);}
      })),
      TextButton(onPressed:()=>Navigator.pop(dialogContext),child:const Text('Cancel')),
    ]))));
    if(scanned==null||!mounted)return;
    final parts=scanned!.split('|');
    if(parts.length!=2){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Invalid QR Pass')));return;}
    setState(()=>busy=true);
    try {
      final entryPhoto=await _capturePhoto();
      if(entryPhoto==null)return;
      final verified=await widget.api.verifyVisitorQr(widget.societyId,parts[0],parts[1],entryPhoto);
      await load();
      if(mounted)showDialog(context:context,builder:(context)=>AlertDialog(
        title:const Text('Visitor Verified'),
        content:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:[
          Text('नाव: '+(verified['visitorName']?.toString()??'Visitor')),
          Text('मोबाईल: '+(verified['mobileNumber']?.toString()??'—')),
          Text('कारण: '+(verified['purpose']?.toString()??'—')),
          const SizedBox(height:8),const Chip(avatar:Icon(Icons.verified,color:Colors.green),label:Text('Owner Approved • Entry Recorded')),
        ]),
        actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Done'))],
      ));
    } catch(e) {
      if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));
    } finally {if(mounted)setState(()=>busy=false);}
  }
  Future<void> viewPhoto(String id,String photoType) async {
    try {
      final bytes=await widget.api.getVisitorPhoto(widget.societyId,id,photoType);
      if(!mounted)return;
      await showDialog(context:context,builder:(context)=>Dialog(child:Padding(padding:const EdgeInsets.all(12),child:Column(mainAxisSize:MainAxisSize.min,children:[
        Text(photoType.toUpperCase(),style:const TextStyle(fontWeight:FontWeight.bold)),
        const SizedBox(height:10),ConstrainedBox(constraints:const BoxConstraints(maxHeight:520,maxWidth:420),child:Image.memory(Uint8List.fromList(bytes),fit:BoxFit.contain)),
        TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Close')),
      ]))));
    } catch(e) { if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e)))); }
  }
  Future<void> act(String id,String action) async {final photo=await _capturePhoto();if(photo==null)return;setState(()=>busy=true);try{await widget.api.uploadVisitorPhoto(widget.societyId,id,action=='check-in'?'entry':'exit',photo);await widget.api.post('/societies/'+widget.societyId+'/security/visitors/'+id+'/'+action,{});await load();}catch(e){if(mounted)setState(()=>error=widget.api.error(e));}finally{if(mounted)setState(()=>busy=false);}}
  Future<void> registerVisitor() async {
    final wingsData=await widget.api.get('/societies/'+widget.societyId+'/wings');
    final wings=wingsData is List?wingsData:<dynamic>[];
    if(!mounted)return;
    if(wings.isEmpty){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Society मध्ये Wing उपलब्ध नाही.')));return;}
    String? wingId,flatId; List<dynamic> flats=[]; String type='guest'; XFile? visitorPhoto,vehiclePhoto;
    final name=TextEditingController(),mobile=TextEditingController(),purpose=TextEditingController(),vehicle=TextEditingController();
    await showDialog(context:context,builder:(dialogContext)=>StatefulBuilder(builder:(context,setDialog)=>AlertDialog(
      title:const Text('नवीन Visitor Entry'),
      content:SizedBox(width:420,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
        TextField(controller:name,decoration:const InputDecoration(labelText:'Visitor नाव')),
        const SizedBox(height:10),TextField(controller:mobile,keyboardType:TextInputType.phone,decoration:const InputDecoration(labelText:'मोबाईल नंबर')),
        const SizedBox(height:10),DropdownButtonFormField<String>(decoration:const InputDecoration(labelText:'Visitor Type'),value:type,items:const [DropdownMenuItem(value:'guest',child:Text('Guest')),DropdownMenuItem(value:'delivery',child:Text('Delivery')),DropdownMenuItem(value:'cab',child:Text('Cab')),DropdownMenuItem(value:'service',child:Text('Service')),DropdownMenuItem(value:'other',child:Text('Other'))],onChanged:(v)=>setDialog(()=>type=v??'guest')),
        const SizedBox(height:10),DropdownButtonFormField<String>(decoration:const InputDecoration(labelText:'Wing'),value:wingId,items:wings.map((x){final w=Map<String,dynamic>.from(x as Map);return DropdownMenuItem(value:w['id'].toString(),child:Text(w['name']?.toString()??w['code'].toString()));}).toList(),onChanged:(v)async{setDialog((){wingId=v;flatId=null;flats=[];});if(v!=null){final d=await widget.api.get('/societies/'+widget.societyId+'/wings/'+v+'/flats');setDialog(()=>flats=d is List?d:[]);}}),
        const SizedBox(height:10),DropdownButtonFormField<String>(decoration:const InputDecoration(labelText:'Flat'),value:flatId,items:flats.map((x){final f=Map<String,dynamic>.from(x as Map);return DropdownMenuItem(value:f['id'].toString(),child:Text(f['flatNumber'].toString()));}).toList(),onChanged:(v)=>setDialog(()=>flatId=v)),
        const SizedBox(height:10),TextField(controller:purpose,decoration:const InputDecoration(labelText:'येण्याचे कारण')),
        const SizedBox(height:10),TextField(controller:vehicle,decoration:const InputDecoration(labelText:'Vehicle Number (Optional)')),
        const SizedBox(height:12),OutlinedButton.icon(onPressed:()async{final p=await _capturePhoto();if(p!=null)setDialog(()=>visitorPhoto=p);},icon:const Icon(Icons.camera_alt),label:Text(visitorPhoto==null?'Visitor Photo (Optional)':'Visitor Photo Captured')),
        OutlinedButton.icon(onPressed:()async{final p=await _capturePhoto();if(p!=null)setDialog(()=>vehiclePhoto=p);},icon:const Icon(Icons.directions_car),label:Text(vehiclePhoto==null?'Vehicle Photo (Optional)':'Vehicle Photo Captured')),
      ]))),
      actions:[TextButton(onPressed:()=>Navigator.pop(dialogContext),child:const Text('Cancel')),FilledButton(onPressed:flatId==null||name.text.trim().length<2||purpose.text.trim().length<2?null:()async{
        try{final created=await widget.api.post('/societies/'+widget.societyId+'/security/visitors',{'flatId':flatId,'visitorName':name.text.trim(),'mobileNumber':mobile.text.trim().isEmpty?null:mobile.text.trim(),'purpose':purpose.text.trim(),'visitorType':type,'vehicleNumber':vehicle.text.trim().isEmpty?null:vehicle.text.trim()});final visitorId=(created as Map)['id'].toString();if(visitorPhoto!=null)await widget.api.uploadVisitorPhoto(widget.societyId,visitorId,'visitor',visitorPhoto!);if(vehiclePhoto!=null)await widget.api.uploadVisitorPhoto(widget.societyId,visitorId,'vehicle',vehiclePhoto!);if(dialogContext.mounted)Navigator.pop(dialogContext);await load();if(mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Visitor नोंदवला. Flat Owner कडे Approval Alert पाठवला आहे.')));}catch(e){if(context.mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}
      },child:const Text('Send Owner Approval'))],
    )));
    name.dispose();mobile.dispose();purpose.dispose();vehicle.dispose();
  }
  @override Widget build(BuildContext context)=>Column(children:[
    Padding(padding:const EdgeInsets.all(12),child:Row(children:[
      Expanded(child:DropdownButtonFormField<String>(value:filter,decoration:const InputDecoration(labelText:'Visitor Status',border:OutlineInputBorder()),items:const [DropdownMenuItem(value:'pending',child:Text('Pending')),DropdownMenuItem(value:'approved',child:Text('Approved')),DropdownMenuItem(value:'checked_in',child:Text('Inside Society')),DropdownMenuItem(value:'checked_out',child:Text('Checked Out')),DropdownMenuItem(value:'denied',child:Text('Denied'))],onChanged:(v){if(v!=null)setState(()=>filter=v);load();})),
      const SizedBox(width:8),IconButton(onPressed:busy?null:scanVisitorQr,icon:const Icon(Icons.qr_code_scanner),tooltip:'Scan Visitor QR'),
      const SizedBox(width:8),IconButton(onPressed:busy?null:registerVisitor,icon:const Icon(Icons.person_add_alt_1),tooltip:'Register Visitor'),
      IconButton(onPressed:loading?null:load,icon:const Icon(Icons.refresh),tooltip:'Refresh'),
    ])),
    if(error.isNotEmpty)Padding(padding:const EdgeInsets.all(8),child:Text(error,style:const TextStyle(color:Colors.red))),
    Expanded(child:loading?const Center(child:CircularProgressIndicator()):rows.isEmpty?const EmptyState(message:'या स्थितीत Visitor उपलब्ध नाहीत.'):ListView.builder(padding:const EdgeInsets.all(12),itemCount:rows.length,itemBuilder:(context,i){
      final v=Map<String,dynamic>.from(rows[i] as Map);final id=v['id'].toString();final status=v['status'].toString();
      return Card(margin:const EdgeInsets.only(bottom:10),child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Text(v['visitorName']?.toString()??'Visitor',style:const TextStyle(fontSize:17,fontWeight:FontWeight.bold)),
        const SizedBox(height:5),Text('Flat '+(v['wingCode']?.toString()??'')+'-'+(v['flatNumber']?.toString()??'')),
        Text(v['visitorType']?.toString().toUpperCase()??'GUEST'),Text(v['purpose']?.toString()??''),
        if(v['mobileNumber']!=null)Text('Mobile: '+v['mobileNumber'].toString()),
        if((v['photoTypes'] as List? ?? []).isNotEmpty)Wrap(spacing:6,children:(v['photoTypes'] as List).map((p)=>ActionChip(avatar:const Icon(Icons.photo,size:16),label:Text(p.toString().toUpperCase()),onPressed:()=>viewPhoto(id,p.toString()))).toList()),
        const SizedBox(height:8),Row(children:[Chip(label:Text(status.toUpperCase())),const Spacer(),
          if(status=='checked_in')FilledButton.icon(onPressed:busy?null:()=>act(id,'check-out'),icon:const Icon(Icons.logout),label:const Text('Check Out')),
        ]),
      ])));
    })),
  ]);
}

class MemberShell extends StatefulWidget {
  const MemberShell({super.key,required this.api,required this.onLogout});
  final ApiClient api; final VoidCallback onLogout;
  @override State<MemberShell> createState()=>_MemberShellState();
}
class _MemberShellState extends State<MemberShell>{
  int index=0; late Future<String?> society=widget.api.storage.read(key:'societyId');
  @override Widget build(BuildContext context)=>FutureBuilder<String?>(future:society,builder:(context,s){
    if(s.connectionState!=ConnectionState.done)return const Scaffold(body:Center(child:CircularProgressIndicator()));
    final id=s.data??''; if(id.isEmpty)return const Scaffold(body:Center(child:Text('Society ID उपलब्ध नाही. पुन्हा Login करा.')));
    final pages=[DashboardPage(api:widget.api,societyId:id),EventsPage(api:widget.api,societyId:id),ContributionsPage(api:widget.api,societyId:id),CommunityPage(api:widget.api,societyId:id),ProfilePage(api:widget.api,societyId:id)];
    return Scaffold(appBar:AppBar(title:const Text('Galaxy Parivar',style:TextStyle(fontWeight:FontWeight.w700)),actions:[IconButton(tooltip:'Logout',onPressed:widget.onLogout,icon:const Icon(Icons.logout))]),
      body:IndexedStack(index:index,children:pages),
      bottomNavigationBar:NavigationBar(selectedIndex:index,onDestinationSelected:(v)=>setState(()=>index=v),destinations:const[
        NavigationDestination(icon:Icon(Icons.home_outlined),selectedIcon:Icon(Icons.home),label:'Home'),
        NavigationDestination(icon:Icon(Icons.event_outlined),selectedIcon:Icon(Icons.event),label:'Events'),
        NavigationDestination(icon:Icon(Icons.account_balance_wallet_outlined),selectedIcon:Icon(Icons.account_balance_wallet),label:'देयके'),
        NavigationDestination(icon:Icon(Icons.groups_outlined),selectedIcon:Icon(Icons.groups),label:'Community'),
        NavigationDestination(icon:Icon(Icons.person_outline),selectedIcon:Icon(Icons.person),label:'Profile'),
      ]));
  });
}

class DashboardPage extends StatelessWidget {
  const DashboardPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'नमस्कार! 👋',api:api,loader:()=>api.get('/societies/'+societyId+'/dashboard/member'),builder:(d){
    final m=Map<String,dynamic>.from(d as Map);
    return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Text('आपल्या सोसायटीचे अपडेट्स',style:Theme.of(context).textTheme.titleMedium),const SizedBox(height:16),
      GridView.count(crossAxisCount:2,shrinkWrap:true,physics:const NeverScrollableScrollPhysics(),crossAxisSpacing:12,mainAxisSpacing:12,childAspectRatio:1.55,children:[
        MetricCard(label:'नवीन Notifications',value:m['unreadNotifications']),MetricCard(label:'Published Notices',value:m['publishedNotices']),
        MetricCard(label:'तक्रारी / सूचना',value:m['mySubmissions']),MetricCard(label:'प्रलंबित',value:m['openSubmissions']),
      ]),
      const SizedBox(height:18),const Card(child:ListTile(leading:Icon(Icons.event_available,color:Color(0xFF3157A4)),title:Text('कार्यक्रम आणि पूजा'),subtitle:Text('कार्यक्रम व योगदान अपडेट्स पुढील टप्प्यात.'))),
    ]);
  });
}

class NoticesPage extends StatelessWidget {
  const NoticesPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'सूचना आणि Announcements',api:api,loader:()=>api.get('/societies/'+societyId+'/announcements'),builder:(d){
    final rows=d is List?d:<dynamic>[]; if(rows.isEmpty)return const EmptyState(message:'सध्या कोणतीही सूचना उपलब्ध नाही.');
    return Column(children:rows.map((item){final n=Map<String,dynamic>.from(item as Map);final p=n['priority']?.toString()??'normal';
      return Card(margin:const EdgeInsets.only(bottom:12),child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Row(children:[Expanded(child:Text(n['title']?.toString()??'सूचना',style:const TextStyle(fontWeight:FontWeight.w700,fontSize:16))),if(p!='normal')Chip(label:Text(p=='urgent'?'तातडीचे':'महत्त्वाचे'))]),
        const SizedBox(height:8),Text(n['message']?.toString()??''),if(n['publishedAt']!=null) ...[const SizedBox(height:10),Text(n['publishedAt'].toString(),style:const TextStyle(fontSize:11,color:Colors.black45))],
      ])));
    }).toList());
  });
}

class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'माझे Profile',api:api,loader:()=>api.get('/societies/'+societyId+'/members/me/profile'),builder:(d){
    final p=Map<String,dynamic>.from(d as Map);final memberships=(p['memberships'] as List? ?? []);
    return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Card(child:Padding(padding:const EdgeInsets.all(20),child:Column(children:[
        const CircleAvatar(radius:34,child:Icon(Icons.person,size:36)),const SizedBox(height:12),
        Text(p['fullName']?.toString()??'Member',style:Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight:FontWeight.bold)),
        Text(p['mobileNumber']?.toString()??'',style:const TextStyle(color:Colors.black54)),if(p['email']!=null)Text(p['email'].toString()),
      ]))),
      const SizedBox(height:16),Text('माझी घरे / Memberships',style:Theme.of(context).textTheme.titleMedium),const SizedBox(height:8),
      if(memberships.isEmpty)const EmptyState(message:'या Login शी Member Profile जोडलेले नाही किंवा Active Membership उपलब्ध नाही.')
      else ...memberships.map((item){final m=Map<String,dynamic>.from(item as Map);return Card(child:ListTile(leading:const Icon(Icons.home_work_outlined),title:Text('Flat '+(m['flatNumber']?.toString()??'-')),subtitle:Text((m['wingName']??m['wingCode']??'').toString()+' • '+(m['relationship']??'').toString())));}),
    ]);
  });
}


class EventsPage extends StatelessWidget {
  const EventsPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'पूजा आणि कार्यक्रम',api:api,loader:()=>api.get('/societies/'+societyId+'/events'),builder:(d){
    final rows=d is List?d:<dynamic>[];
    if(rows.isEmpty)return const EmptyState(message:'अद्याप कोणतेही कार्यक्रम जाहीर झालेले नाहीत.');
    return Column(children:rows.map((item){final e=Map<String,dynamic>.from(item as Map);
      final date=e['eventDate']?.toString()??'';
      return Card(margin:const EdgeInsets.only(bottom:12),child:ListTile(
        leading:const CircleAvatar(child:Icon(Icons.celebration_outlined)),
        title:Text(e['title']?.toString()??'कार्यक्रम',style:const TextStyle(fontWeight:FontWeight.w700)),
        subtitle:Text((e['eventType']??'event').toString()+' • '+date+'\n'+(e['description']??'').toString()),
        isThreeLine:true,
        trailing:Column(mainAxisAlignment:MainAxisAlignment.center,children:[Text('₹'+(e['contributionPerFlat']??0).toString()),Text(e['status']?.toString()??'')]),
      ));
    }).toList());
  });
}

class ContributionsPage extends StatelessWidget {
  const ContributionsPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'माझे Contribution आणि Payments',api:api,loader:()=>api.get('/societies/'+societyId+'/my/contributions'),builder:(d){
    final rows=d is List?d:<dynamic>[];
    if(rows.isEmpty)return const EmptyState(message:'तुमच्या नावावर कोणतेही Contribution उपलब्ध नाही. Member Profile Login शी जोडलेले आहे का ते तपासा.');
    return Column(children:rows.map((item){final c=Map<String,dynamic>.from(item as Map);
      final status=c['contributionStatus']?.toString()??'pending';
      final paymentStatus=c['latestPaymentStatus']?.toString();
      final id=c['contributionId']?.toString()??'';
      return Card(margin:const EdgeInsets.only(bottom:12),child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Row(children:[Expanded(child:Text(c['eventTitle']?.toString()??'कार्यक्रम',style:const TextStyle(fontWeight:FontWeight.w700,fontSize:16))),Chip(label:Text(status=='paid'?'भरले':status=='waived'?'माफ':'बाकी'))]),
        const SizedBox(height:6),
        Text('Flat '+(c['flatNumber']?.toString()??'-')+' • '+(c['wingCode']?.toString()??'')),
        const SizedBox(height:8),
        Row(mainAxisAlignment:MainAxisAlignment.spaceBetween,children:[
          Text('देय रक्कम',style:TextStyle(color:Colors.black54)),
          Text('₹'+(c['amountDue']??0).toString(),style:const TextStyle(fontWeight:FontWeight.w800,fontSize:18)),
        ]),
        if(paymentStatus!=null)Padding(padding:const EdgeInsets.only(top:6),child:Text('Payment: '+paymentStatus,style:TextStyle(color:paymentStatus=='approved'?Colors.green:Colors.orange))),
        const SizedBox(height:8),
        if(status=='pending' && paymentStatus!='pending')
          Align(alignment:Alignment.centerRight,child:FilledButton.tonal(onPressed:()=>showDialog(context:context,builder:(_)=>PaymentDialog(api:api,societyId:societyId,contributionId:id,amount:(c['amountDue'] as num?)?.toDouble()??0)),child:const Text('Payment नोंदवा')))
        else if(paymentStatus=='pending')
          const Align(alignment:Alignment.centerRight,child:Text('Treasurer approval प्रलंबित',style:TextStyle(color:Colors.orange))),
        if(paymentStatus=='approved' && c['latestPaymentId']!=null)
          Align(alignment:Alignment.centerRight,child:TextButton.icon(onPressed:()=>showReceipt(context,api,societyId,c['latestPaymentId'].toString()),icon:const Icon(Icons.receipt_long),label:const Text('Receipt पहा'))),
      ])));
    }).toList());
  });
}

class PaymentDialog extends StatefulWidget {
  const PaymentDialog({super.key,required this.api,required this.societyId,required this.contributionId,required this.amount});
  final ApiClient api;final String societyId,contributionId;final double amount;
  @override State<PaymentDialog> createState()=>_PaymentDialogState();
}
class _PaymentDialogState extends State<PaymentDialog>{
  String method='upi';final reference=TextEditingController();bool busy=false;String? errorText;
  @override void dispose(){reference.dispose();super.dispose();}
  Future<void> submit()async{
    if(method=='upi' && reference.text.trim().isEmpty){setState(()=>errorText='UPI Transaction Reference भरा.');return;}
    setState(() { busy = true; errorText = null; });
    try{
      await widget.api.post('/societies/'+widget.societyId+'/contributions/'+widget.contributionId+'/payments',{
        'amount':widget.amount,'paymentMethod':method,'transactionReference':reference.text.trim().isEmpty?null:reference.text.trim(),
      });
      if(mounted){Navigator.pop(context);ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Payment नोंदवले. Treasurer approval आवश्यक आहे.')));}
    }catch(e){setState(()=>errorText=widget.api.error(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>AlertDialog(title:const Text('Payment नोंदवा'),content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    Text('देय रक्कम: ₹'+widget.amount.toStringAsFixed(2),style:const TextStyle(fontWeight:FontWeight.bold)),
    const SizedBox(height:14),
    DropdownButtonFormField<String>(value:method,decoration:const InputDecoration(labelText:'Payment Method',border:OutlineInputBorder()),items:const[
      DropdownMenuItem(value:'upi',child:Text('UPI')),DropdownMenuItem(value:'cash',child:Text('Cash')),DropdownMenuItem(value:'bank_transfer',child:Text('Bank Transfer')),
    ],onChanged:busy?null:(v)=>setState(()=>method=v??'upi')),
    const SizedBox(height:12),
    TextField(controller:reference,decoration:InputDecoration(labelText:method=='upi'?'UPI Transaction Reference *':'Transaction / Receipt Reference (optional)',border:const OutlineInputBorder())),
    if(errorText!=null)Padding(padding:const EdgeInsets.only(top:10),child:Text(errorText!,style:const TextStyle(color:Colors.red))),
    const SizedBox(height:8),const Text('नोंद केल्यानंतर Treasurer तपासणी व मंजुरी देईल. ही online payment gateway सुविधा नाही.',style:TextStyle(fontSize:12,color:Colors.black54)),
  ])),actions:[TextButton(onPressed:busy?null:()=>Navigator.pop(context),child:const Text('Cancel')),FilledButton(onPressed:busy?null:submit,child:busy?const SizedBox(height:16,width:16,child:CircularProgressIndicator(strokeWidth:2)):const Text('Submit'))]);
}

Future<void> showReceipt(BuildContext context,ApiClient api,String societyId,String paymentId)async{
  showDialog(context:context,builder:(_)=>const AlertDialog(content:Row(children:[CircularProgressIndicator(),SizedBox(width:16),Text('Receipt लोड होत आहे...')])));
  try{
    final data=Map<String,dynamic>.from(await api.get('/societies/'+societyId+'/my/payments/'+paymentId+'/receipt') as Map);
    if(!context.mounted)return;
    Navigator.pop(context);
    showDialog(context:context,builder:(_)=>AlertDialog(title:const Text('Payment Receipt'),content:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:[
      Text(data['societyName']?.toString()??'Galaxy Parivar',style:const TextStyle(fontWeight:FontWeight.bold)),
      const Divider(),Text('Receipt: '+(data['receiptNumber']?.toString()??'-')),
      Text('Member: '+(data['payerName']?.toString()??'-')),
      Text('Event: '+(data['eventTitle']?.toString()??'-')),
      Text('Flat: '+(data['wingCode']?.toString()??'')+' '+(data['flatNumber']?.toString()??'')),
      Text('Amount: ₹'+(data['amount']?.toString()??'0')),
      Text('Method: '+(data['paymentMethod']?.toString()??'-')),
      Text('Paid: '+(data['paidAt']?.toString()??'-')),
      Text('Approved by: '+(data['approvedBy']?.toString()??'-')),
    ]),actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Close'))]));
  }catch(e){if(context.mounted){Navigator.pop(context);ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(api.error(e))));}}
}


class CommunityPage extends StatelessWidget {
  const CommunityPage({super.key,required this.api,required this.societyId});
  final ApiClient api; final String societyId;
  @override Widget build(BuildContext context)=>DefaultTabController(length:5,child:Column(children:[
    Material(color:Colors.white,child:TabBar(isScrollable:true,tabs:const[
      Tab(text:'सूचना'),Tab(text:'Notifications'),Tab(text:'Visitor Approval'),Tab(text:'तक्रार / सूचना'),Tab(text:'Gallery'),
    ])),
    Expanded(child:TabBarView(children:[
      NoticesPage(api:api,societyId:societyId),
      NotificationsPage(api:api,societyId:societyId),
      OwnerVisitorApprovalsPage(api:api,societyId:societyId),
      FeedbackPage(api:api,societyId:societyId),
      const GalleryPlaceholder(),
    ])),
  ]));
}

class NotificationsPage extends StatefulWidget {
  const NotificationsPage({super.key,required this.api,required this.societyId});
  final ApiClient api;final String societyId;
  @override State<NotificationsPage> createState()=>_NotificationsPageState();
}
class _NotificationsPageState extends State<NotificationsPage> {
  bool loading=true,busy=false;String error='';List<dynamic> rows=[];
  @override void initState(){super.initState();load();}
  Future<void> load() async {setState(()=>loading=true);try{final d=await widget.api.get('/societies/'+widget.societyId+'/notifications');if(mounted)setState(()=>rows=d is List?d:[]);}catch(e){if(mounted)setState(()=>error=widget.api.error(e));}finally{if(mounted)setState(()=>loading=false);}}
  Future<void> markRead(String id) async {try{await widget.api.patch('/societies/'+widget.societyId+'/notifications/'+id+'/read',{});await load();}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}}
  Future<void> decide(String visitorId,String status,String notificationId) async {
    setState(()=>busy=true);
    try{
      await widget.api.post('/societies/'+widget.societyId+'/security/visitors/'+visitorId+'/owner-decision',{'status':status});
      await widget.api.patch('/societies/'+widget.societyId+'/notifications/'+notificationId+'/read',{});
      await load();
      if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(status=='approved'?'Visitor प्रवेश मंजूर केला.':'Visitor प्रवेश नाकारला.')));
    }catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>RefreshIndicator(onRefresh:load,child:ListView(padding:const EdgeInsets.all(12),children:[
    Row(children:[Expanded(child:Text('माझ्या Notifications',style:Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight:FontWeight.w800))),IconButton(onPressed:loading?null:load,icon:const Icon(Icons.refresh))]),
    if(loading)const Padding(padding:EdgeInsets.all(30),child:Center(child:CircularProgressIndicator()))
    else if(error.isNotEmpty)Text(error)
    else if(rows.isEmpty)const EmptyState(message:'नवीन Notifications नाहीत.')
    else ...rows.map((item){
      final n=Map<String,dynamic>.from(item as Map);final unread=n['readAt']==null;final id=n['id'].toString();
      final visitorApproval=n['type']=='visitor_approval'&&n['entityType']=='society_visitor'&&n['entityId']!=null&&unread;
      return Card(margin:const EdgeInsets.only(bottom:10),child:Padding(padding:const EdgeInsets.all(12),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        ListTile(contentPadding:EdgeInsets.zero,leading:Icon(unread?Icons.notifications_active_outlined:Icons.notifications_none,color:unread?Theme.of(context).colorScheme.primary:Colors.grey),title:Text(n['title']?.toString()??'Notification',style:TextStyle(fontWeight:unread?FontWeight.bold:FontWeight.normal)),subtitle:Text((n['message']??'').toString()+'\\n'+(n['createdAt']??'').toString()),isThreeLine:true,trailing:unread?IconButton(tooltip:'वाचले',icon:const Icon(Icons.done),onPressed:()=>markRead(id)):const Icon(Icons.check_circle,color:Colors.green)),
        if(visitorApproval)Row(children:[
          Expanded(child:OutlinedButton.icon(onPressed:busy?null:()=>decide(n['entityId'].toString(),'denied',id),icon:const Icon(Icons.close),label:const Text('Deny'))),
          const SizedBox(width:10),
          Expanded(child:FilledButton.icon(onPressed:busy?null:()=>decide(n['entityId'].toString(),'approved',id),icon:const Icon(Icons.check),label:const Text('Approve'))),
        ]),
      ])));
    }),
  ]));
}

class OwnerVisitorApprovalsPage extends StatefulWidget {
  const OwnerVisitorApprovalsPage({super.key,required this.api,required this.societyId,this.focusVisitorId});
  final ApiClient api; final String societyId; final String? focusVisitorId;
  @override State<OwnerVisitorApprovalsPage> createState()=>_OwnerVisitorApprovalsPageState();
}
class _OwnerVisitorApprovalsPageState extends State<OwnerVisitorApprovalsPage> {
  bool loading=true,busy=false; String error=''; List<dynamic> visitors=[];
  @override void initState(){super.initState();load();}
  Future<void> load() async {
    setState(()=>loading=true);
    try{final d=await widget.api.get('/societies/'+widget.societyId+'/security/visitors/my/pending-approvals');if(mounted)setState(()=>visitors=d is List?d:[]);}
    catch(e){if(mounted)setState(()=>error=widget.api.error(e));}
    finally{if(mounted)setState(()=>loading=false);}
  }
  Future<void> decide(String id,String status) async {
    setState(()=>busy=true);
    try{
      final result=await widget.api.post('/societies/'+widget.societyId+'/security/visitors/'+id+'/owner-decision',{'status':status});
      await load();
      if(mounted&&status=='approved'&&result is Map&&result['qrPassToken']!=null) {
        await showDialog(context:context,builder:(context)=>AlertDialog(
          title:const Text('Visitor QR Pass'),
          content:Column(mainAxisSize:MainAxisSize.min,children:[
            const Text('हा QR Gate वर दाखवा. Pass 24 तास वैध असून एकदाच वापरता येईल.',textAlign:TextAlign.center),
            const SizedBox(height:14),QrImageView(data:id+'|'+result['qrPassToken'].toString(),size:240),
            const SizedBox(height:8),Text('वैधता: '+result['qrPassExpiresAt'].toString(),style:const TextStyle(fontSize:11)),
          ]),
          actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Close'))],
        ));
      }
      if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(status=='approved'?'Visitor ला प्रवेश मंजूर केला.':'Visitor प्रवेश नाकारला.')));
    }catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(widget.api.error(e))));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>RefreshIndicator(onRefresh:load,child:ListView(padding:const EdgeInsets.all(16),children:[
    Text('Visitor Approval',style:Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight:FontWeight.w800)),
    const SizedBox(height:6),const Text('तुमच्या Flat वर आलेल्या Visitor ला प्रवेश देण्यापूर्वी येथे मंजुरी द्या.',style:TextStyle(color:Colors.black54)),
    const SizedBox(height:14),
    if(loading)const Padding(padding:EdgeInsets.all(30),child:Center(child:CircularProgressIndicator()))
    else if(error.isNotEmpty)Column(children:[Text(error),TextButton.icon(onPressed:load,icon:const Icon(Icons.refresh),label:const Text('पुन्हा प्रयत्न करा'))])
    else if(visitors.isEmpty)const EmptyState(message:'सध्या कोणतीही Visitor Approval Request नाही.')
    else ...visitors.map((item){
      final v=Map<String,dynamic>.from(item as Map);final id=v['id'].toString();
      return Card(color:widget.focusVisitorId==id?Theme.of(context).colorScheme.primaryContainer:null,margin:const EdgeInsets.only(bottom:12),child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Row(children:[const Icon(Icons.doorbell_outlined,color:Color(0xFF3157A4)),const SizedBox(width:8),Expanded(child:Text(v['visitorName']?.toString()??'Visitor',style:const TextStyle(fontWeight:FontWeight.bold,fontSize:17))),const Chip(label:Text('Approval'))]),
        const SizedBox(height:6),Text('तुमचा Flat: '+(v['wingCode']?.toString()??'')+'-'+(v['flatNumber']?.toString()??'')),
        Text('Visitor Type: '+(v['visitorType']?.toString()??'guest')),
        if(v['mobileNumber']!=null)Text('मोबाईल: '+v['mobileNumber'].toString()),
        Text('कारण: '+(v['purpose']?.toString()??'')),
        Text('वेळ: '+(v['createdAt']?.toString()??''),style:const TextStyle(fontSize:11,color:Colors.black54)),
        const SizedBox(height:12),Row(children:[
          Expanded(child:OutlinedButton.icon(onPressed:busy?null:()=>decide(id,'denied'),icon:const Icon(Icons.close),label:const Text('Deny'))),
          const SizedBox(width:10),
          Expanded(child:FilledButton.icon(onPressed:busy?null:()=>decide(id,'approved'),icon:const Icon(Icons.check),label:const Text('Approve'))),
        ]),
      ])));
    }),
  ]));
}

class FeedbackPage extends StatelessWidget {
  const FeedbackPage({super.key,required this.api,required this.societyId});
  final ApiClient api;final String societyId;
  @override Widget build(BuildContext context)=>DataPage(title:'माझ्या तक्रारी आणि सूचना',api:api,loader:()=>api.get('/societies/'+societyId+'/my/feedback'),builder:(d){
    final rows=d is List?d:<dynamic>[];
    return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Align(alignment:Alignment.centerRight,child:FilledButton.icon(onPressed:()=>showFeedbackDialog(context,api,societyId),icon:const Icon(Icons.add),label:const Text('नवीन नोंद'))),
      const SizedBox(height:12),
      if(rows.isEmpty)const EmptyState(message:'अद्याप तक्रार किंवा सूचना नोंदवलेली नाही.'),
      ...rows.map((item){final f=Map<String,dynamic>.from(item as Map);final complaint=f['category']=='complaint';
        return Card(margin:const EdgeInsets.only(bottom:10),child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          Row(children:[Expanded(child:Text(f['subject']?.toString()??'',style:const TextStyle(fontWeight:FontWeight.bold))),Chip(label:Text(complaint?'तक्रार':'सूचना'))]),
          Text(f['message']?.toString()??''),const SizedBox(height:8),
          Text('Status: '+(f['status']??'open').toString(),style:const TextStyle(fontWeight:FontWeight.w600)),
          if(f['response']!=null && f['response'].toString().isNotEmpty)Padding(padding:const EdgeInsets.only(top:8),child:Text('Committee उत्तर: '+f['response'].toString())),
          const SizedBox(height:4),Text((f['createdAt']??'').toString(),style:const TextStyle(fontSize:11,color:Colors.black45)),
        ])));
      }),
    ]);
  });
}

Future<void> showFeedbackDialog(BuildContext context,ApiClient api,String societyId)async{
  String category='complaint';final subject=TextEditingController(),message=TextEditingController();bool busy=false;
  await showDialog(context:context,builder:(dialogContext)=>StatefulBuilder(builder:(context,setDialog)=>AlertDialog(
    title:const Text('तक्रार / सूचना नोंदवा'),
    content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      DropdownButtonFormField<String>(value:category,decoration:const InputDecoration(labelText:'प्रकार'),items:const[
        DropdownMenuItem(value:'complaint',child:Text('तक्रार')),DropdownMenuItem(value:'suggestion',child:Text('सूचना')),
      ],onChanged:(v)=>setDialog(()=>category=v??'complaint')),
      const SizedBox(height:12),TextField(controller:subject,maxLength:160,decoration:const InputDecoration(labelText:'विषय',border:OutlineInputBorder())),
      const SizedBox(height:12),TextField(controller:message,minLines:3,maxLines:5,decoration:const InputDecoration(labelText:'सविस्तर माहिती',border:OutlineInputBorder())),
    ])),
    actions:[
      TextButton(onPressed:busy?null:()=>Navigator.pop(dialogContext),child:const Text('रद्द करा')),
      FilledButton(onPressed:busy?null:()async{
        if(subject.text.trim().length<3||message.text.trim().length<5){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('विषय व माहिती योग्य भरा.')));return;}
        setDialog(()=>busy=true);
        try{await api.post('/societies/'+societyId+'/feedback',{'category':category,'subject':subject.text.trim(),'message':message.text.trim()});
          if(dialogContext.mounted)Navigator.pop(dialogContext);
          if(context.mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('तुमची नोंद यशस्वी झाली.')));
        }catch(e){if(context.mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(api.error(e))));setDialog(()=>busy=false);}
      },child:busy?const SizedBox(width:16,height:16,child:CircularProgressIndicator(strokeWidth:2)):const Text('Submit')),
    ],
  )));
  subject.dispose();message.dispose();
}

class GalleryPlaceholder extends StatelessWidget{
  const GalleryPlaceholder({super.key});
  @override Widget build(BuildContext context)=>ListView(padding:const EdgeInsets.all(24),children:[
    const SizedBox(height:30),const Icon(Icons.photo_library_outlined,size:64,color:Color(0xFF3157A4)),
    const SizedBox(height:18),Text('Society Gallery',style:Theme.of(context).textTheme.titleLarge,textAlign:TextAlign.center),
    const SizedBox(height:8),const Text('कार्यक्रमांचे फोटो आणि व्हिडिओ येथे दिसतील. Gallery साठी सुरक्षित media upload आणि storage backend अजून जोडलेले नाही.',textAlign:TextAlign.center,style:TextStyle(color:Colors.black54)),
    const SizedBox(height:18),const Center(child:Chip(label:Text('पुढील टप्प्यात उपलब्ध'))),
  ]);
}

class DataPage extends StatefulWidget {
  const DataPage({super.key,required this.title,required this.api,required this.loader,required this.builder});
  final String title;final ApiClient api;final Future<dynamic> Function() loader;final Widget Function(dynamic) builder;
  @override State<DataPage> createState()=>_DataPageState();
}
class _DataPageState extends State<DataPage>{
  late Future<dynamic> request;
  @override void initState(){super.initState();request=widget.loader();}
  void reload()=>setState(()=>request=widget.loader());
  @override Widget build(BuildContext context)=>RefreshIndicator(onRefresh:()async{reload();await request;},child:ListView(padding:const EdgeInsets.all(16),children:[
    Text(widget.title,style:Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight:FontWeight.w800)),const SizedBox(height:16),
    FutureBuilder<dynamic>(future:request,builder:(context,s){
      if(s.connectionState!=ConnectionState.done)return const Padding(padding:EdgeInsets.all(40),child:Center(child:CircularProgressIndicator()));
      if(s.hasError)return Column(children:[Text(widget.api.error(s.error!),textAlign:TextAlign.center),const SizedBox(height:12),OutlinedButton.icon(onPressed:reload,icon:const Icon(Icons.refresh),label:const Text('पुन्हा प्रयत्न करा'))]);
      return widget.builder(s.data);
    }),
  ]));
}
class MetricCard extends StatelessWidget{
  const MetricCard({super.key,required this.label,required this.value});final String label;final dynamic value;
  @override Widget build(BuildContext context)=>Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,mainAxisAlignment:MainAxisAlignment.center,children:[
    Text(value?.toString()??'0',style:Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight:FontWeight.w800,color:const Color(0xFF3157A4))),const SizedBox(height:4),Text(label,style:const TextStyle(fontSize:12,color:Colors.black54)),
  ])));
}
class EmptyState extends StatelessWidget{
  const EmptyState({super.key,required this.message});final String message;
  @override Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.symmetric(vertical:32),child:Center(child:Text(message,textAlign:TextAlign.center,style:const TextStyle(color:Colors.black54))));
}
