import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../config/app_theme.dart';

const _days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _contributions = [120.0, 340.0, 210.0, 450.0, 560.0, 780.0, 890.0];

class WeeklyContributionChart extends StatelessWidget {
  const WeeklyContributionChart({super.key, this.compact = false, this.bonus = 0});
  final bool compact;
  final int bonus;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Row(children: [Expanded(child: Text('Weekly Contribution', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700, fontSize: compact ? 12 : 14))), if (!compact) const Icon(Icons.more_horiz, color: NuvoraColors.muted, size: 18)]),
    const SizedBox(height: 5),
    Expanded(child: BarChart(BarChartData(
      maxY: (1000 + bonus).toDouble(), minY: 0, barTouchData: BarTouchData(enabled: true),
      gridData: FlGridData(show: !compact, drawVerticalLine: false, horizontalInterval: 250, getDrawingHorizontalLine: (_) => FlLine(color: Colors.white.withValues(alpha: .045))),
      borderData: FlBorderData(show: false),
      titlesData: FlTitlesData(leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)), topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)), rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)), bottomTitles: AxisTitles(sideTitles: SideTitles(showTitles: true, reservedSize: 20, getTitlesWidget: (value, _) { final i = value.toInt().clamp(0, 6); return Padding(padding: const EdgeInsets.only(top: 4), child: Text(_days[i], style: TextStyle(color: i > 4 ? NuvoraColors.goldLight : NuvoraColors.muted, fontSize: compact ? 7 : 9))); }))),
      barGroups: List.generate(7, (i) => BarChartGroupData(x: i, barRods: [BarChartRodData(toY: _contributions[i] + (i == 6 ? bonus : 0), width: compact ? 9 : 18, borderRadius: BorderRadius.circular(5), gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: i > 4 ? [const Color(0xFF9A681B), NuvoraColors.goldLight] : [const Color(0xFF54218A), NuvoraColors.purpleLight]))])),
    ))),
    Row(mainAxisAlignment: MainAxisAlignment.center, children: [Text(_format(4260 + bonus), style: TextStyle(color: NuvoraColors.goldLight, fontSize: compact ? 21 : 26, fontWeight: FontWeight.w800)), const SizedBox(width: 5), const Text('total', style: TextStyle(color: NuvoraColors.muted, fontSize: 9))]),
  ]);
}

String _format(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');

class FamilyIncomeLineChart extends StatelessWidget {
  const FamilyIncomeLineChart({super.key});
  @override
  Widget build(BuildContext context) => LineChart(LineChartData(
    minX: 0, maxX: 6, minY: 0, maxY: 100,
    gridData: FlGridData(show: false, drawVerticalLine: false), borderData: FlBorderData(show: false),
    titlesData: const FlTitlesData(leftTitles: AxisTitles(sideTitles: SideTitles(showTitles: false)), rightTitles: AxisTitles(sideTitles: SideTitles(showTitles: false)), topTitles: AxisTitles(sideTitles: SideTitles(showTitles: false)), bottomTitles: AxisTitles(sideTitles: SideTitles(showTitles: false))),
    lineBarsData: [LineChartBarData(isCurved: true, color: NuvoraColors.purpleLight, barWidth: 3, dotData: const FlDotData(show: true), belowBarData: BarAreaData(show: true, gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [NuvoraColors.purple.withValues(alpha: .36), NuvoraColors.purple.withValues(alpha: 0)])), spots: const [FlSpot(0,22), FlSpot(1,34), FlSpot(2,29), FlSpot(3,55), FlSpot(4,47), FlSpot(5,79), FlSpot(6,92)])],
  ));
}
