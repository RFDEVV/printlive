import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'screens/dashboard_screen.dart';
import 'screens/stream_settings_screen.dart';
import 'providers/stream_provider.dart';

void main() {
  runApp(const PrintLiveApp());
}

class PrintLiveApp extends StatelessWidget {
  const PrintLiveApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider(
      create: (_) => StreamProvider(),
      child: MaterialApp(
        title: 'PrintLive Flutter',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xFFE94560),
            brightness: Brightness.dark,
          ),
          useMaterial3: true,
        ),
        initialRoute: '/',
        routes: {
          '/': (context) => const DashboardScreen(),
          '/stream-settings': (context) => const StreamSettingsScreen(),
        },
      ),
    );
  }
}