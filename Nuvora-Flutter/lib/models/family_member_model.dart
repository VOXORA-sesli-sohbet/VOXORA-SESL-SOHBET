class FamilyMemberModel {
  const FamilyMemberModel({
    required this.id,
    required this.displayName,
    required this.role,
    required this.contributionPoints,
    required this.avatarColor,
    this.isSpeaking = false,
    this.isHost = false,
    this.inventory = const [],
  });

  final String id;
  final String displayName;
  final String role;
  final int contributionPoints;
  final int avatarColor;
  final bool isSpeaking;
  final bool isHost;
  final List<String> inventory;

  FamilyMemberModel copyWith({bool? isSpeaking, int? contributionPoints}) => FamilyMemberModel(
    id: id, displayName: displayName, role: role,
    contributionPoints: contributionPoints ?? this.contributionPoints,
    avatarColor: avatarColor, isSpeaking: isSpeaking ?? this.isSpeaking,
    isHost: isHost, inventory: inventory,
  );
}

class FamilyRoomMessage {
  const FamilyRoomMessage({required this.sender, required this.text, this.isGift = false, this.giftName});
  final String sender;
  final String text;
  final bool isGift;
  final String? giftName;
}

class LuxuryGift {
  const LuxuryGift(this.name, this.emoji, this.price, this.category, this.rarity);
  final String name;
  final String emoji;
  final int price;
  final String category;
  final String rarity;
}
