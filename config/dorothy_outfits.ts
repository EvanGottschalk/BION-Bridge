// Outfits the faucet's "Shuffle Outfit" button picks from at random.
// To add one: drop a square PNG into src/image/dorothy_outfits/, import it
// here and add it to DOROTHY_OUTFITS.

import type { StaticImageData } from 'next/image';
import o01 from '../src/image/dorothy_outfits/evanonearth_batman_costume_--ar_11_--v_6.1_aa6a15fb-147e-4b46-bb1e-a2e119b4eb35_1.png';
import o02 from '../src/image/dorothy_outfits/evanonearth_batman_costume_--ar_11_--v_6.1_aa6a15fb-147e-4b46-bb1e-a2e119b4eb35_3.png';
import o03 from '../src/image/dorothy_outfits/evanonearth_black_lab_coat_--ar_11_--v_6.1_22e3eb06-1104-4a9b-b1e8-65836de824a9_2.png';
import o04 from '../src/image/dorothy_outfits/evanonearth_black_tuxedo_suit_--ar_11_--v_6.1_8b5e47f5-68dc-4ee2-a9e4-54b79749b887_2.png';
import o05 from '../src/image/dorothy_outfits/evanonearth_blue_lab_coat_--ar_11_--v_6.1_8c5c21d9-cc8a-46d5-9db3-798dca6a743d_2.png';
import o06 from '../src/image/dorothy_outfits/evanonearth_blue_lab_coat_--ar_11_--v_6.1_8c5c21d9-cc8a-46d5-9db3-798dca6a743d_3.png';
import o07 from '../src/image/dorothy_outfits/evanonearth_blue_tuxedo_suit_--ar_11_--v_6.1_c3ef6614-a99c-4af2-8e6e-9c994df8861c_2.png';
import o08 from '../src/image/dorothy_outfits/evanonearth_blue_tuxedo_suit_--ar_11_--v_6.1_c3ef6614-a99c-4af2-8e6e-9c994df8861c_3.png';
import o09 from '../src/image/dorothy_outfits/evanonearth_farmers_outfit_--ar_11_--v_6.1_d71f1ead-9686-480a-943c-a0d83c8a2224_0.png';
import o10 from '../src/image/dorothy_outfits/evanonearth_farmers_outfit_--ar_11_--v_6.1_d71f1ead-9686-480a-943c-a0d83c8a2224_1.png';
import o11 from '../src/image/dorothy_outfits/evanonearth_farmers_outfit_--ar_11_--v_6.1_d71f1ead-9686-480a-943c-a0d83c8a2224_2.png';
import o12 from '../src/image/dorothy_outfits/evanonearth_futuristic_green_space_suit_--ar_11_--v_6.1_537f8bd3-adb5-4d64-8fc5-531bec6209e3_2.png';
import o13 from '../src/image/dorothy_outfits/evanonearth_futuristic_orange_space_suit_--ar_11_--v_6.1_eff97a92-6555-43e4-8268-cfbe7ea5ea9e_0.png';
import o14 from '../src/image/dorothy_outfits/evanonearth_futuristic_pink_space_suit_--ar_11_--v_6.1_3e67cd8c-0def-4fc4-94ed-bf272da78d66_0.png';
import o15 from '../src/image/dorothy_outfits/evanonearth_futuristic_pink_space_suit_--ar_11_--v_6.1_3e67cd8c-0def-4fc4-94ed-bf272da78d66_1.png';
import o16 from '../src/image/dorothy_outfits/evanonearth_futuristic_purple_space_suit_--ar_11_--v_6.1_4701850d-f809-44c9-aca1-fbc6da0f922e_2.png';
import o17 from '../src/image/dorothy_outfits/evanonearth_futuristic_red_space_suit_--ar_11_--v_6.1_dfe1fcd3-1086-4c5f-b7cc-54afafe97e5e_1.png';
import o18 from '../src/image/dorothy_outfits/evanonearth_futuristic_red_space_suit_--ar_11_--v_6.1_dfe1fcd3-1086-4c5f-b7cc-54afafe97e5e_3.png';
import o19 from '../src/image/dorothy_outfits/evanonearth_futuristic_red_space_suit_--no_green_--ar_11_--v__dd8564b6-780b-47ee-a825-cfd4ca3d6279_2.png';
import o20 from '../src/image/dorothy_outfits/evanonearth_futuristic_yellow_space_suit_--ar_11_--v_6.1_e27c774d-a006-4ba6-a35a-365d24075c72_0.png';
import o21 from '../src/image/dorothy_outfits/evanonearth_gardeners_clothes_--ar_11_--v_6.1_3741fd95-b89c-44f0-a2ec-8047548404be_2.png';
import o22 from '../src/image/dorothy_outfits/evanonearth_gardeners_outfit_--ar_11_--v_6.1_c7842cbd-c222-4a1a-b459-ed70ecd38c4f_0.png';
import o23 from '../src/image/dorothy_outfits/evanonearth_green_lab_coat_--ar_11_--v_6.1_d4095a25-da65-45f5-8f09-a2b69109717d_0.png';
import o24 from '../src/image/dorothy_outfits/evanonearth_green_lab_coat_--ar_11_--v_6.1_d4095a25-da65-45f5-8f09-a2b69109717d_2.png';
import o25 from '../src/image/dorothy_outfits/evanonearth_green_tuxedo_suit_--ar_11_--v_6.1_72825f5c-3ee5-41fe-bac2-55deb34a522a_2.png';
import o26 from '../src/image/dorothy_outfits/evanonearth_iron_man_suit_--ar_11_--v_6.1_9cd256d8-4856-403c-915b-00df3e2c8665_2.png';
import o27 from '../src/image/dorothy_outfits/evanonearth_orange_lab_coat_--ar_11_--v_6.1_9b0602b5-980a-480b-8a18-c3e2a9a3c538_1.png';
import o28 from '../src/image/dorothy_outfits/evanonearth_orange_tuxedo_suit_--ar_11_--v_6.1_664edc80-e0d0-499c-bb59-a2ca46589f64_3.png';
import o29 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_black_dress_--ar_11_--v_6.1_3d7f8efa-b841-423f-9654-a4d639f66214_0.png';
import o30 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_black_dress_--ar_11_--v_6.1_3d7f8efa-b841-423f-9654-a4d639f66214_1.png';
import o31 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_black_dress_--ar_11_--v_6.1_3d7f8efa-b841-423f-9654-a4d639f66214_2.png';
import o32 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_blue_dress_--ar_11_--v_6.1_2545154c-c00f-4829-82cf-c2748ad9d0a5_1.png';
import o33 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_golden_dress_--ar_11_--v_6.1_09151728-4ee8-4fe6-b4e7-0df4db41e98f_3.png';
import o34 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_green_dress_--ar_11_--v_6.1_7e08340b-ac27-4860-80e1-371f923a8773_1.png';
import o35 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_green_dress_--ar_11_--v_6.1_7e08340b-ac27-4860-80e1-371f923a8773_2.png';
import o36 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_orange_dress_--ar_11_--v_6.1_c360aec8-b0ff-4612-8384-5c1656e923f3_1.png';
import o37 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_purple_dress_--ar_11_--v_6.1_c087bc81-b176-4d32-8646-678c7240cd6f_1.png';
import o38 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_red_dress_--ar_11_--v_6.1_c13f327d-0f59-4449-a5c7-ec73e7f27272_1.png';
import o39 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_red_dress_--ar_11_--v_6.1_c13f327d-0f59-4449-a5c7-ec73e7f27272_2.png';
import o40 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_red_dress_--ar_11_--v_6.1_c13f327d-0f59-4449-a5c7-ec73e7f27272_3.png';
import o41 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_yellow_dress_--ar_11_--v_6.1_48a84aa8-8303-4add-a8c3-ec5647a6e474_1.png';
import o42 from '../src/image/dorothy_outfits/evanonearth_ornage_and_beautiful_yellow_dress_--ar_11_--v_6.1_48a84aa8-8303-4add-a8c3-ec5647a6e474_3.png';
import o43 from '../src/image/dorothy_outfits/evanonearth_purple_lab_coat_--ar_11_--v_6.1_d373e06a-40c7-40fa-93a9-60fb2e979822_1.png';
import o44 from '../src/image/dorothy_outfits/evanonearth_purple_lab_coat_--ar_11_--v_6.1_d373e06a-40c7-40fa-93a9-60fb2e979822_3.png';
import o45 from '../src/image/dorothy_outfits/evanonearth_purple_tuxedo_suit_--ar_11_--v_6.1_e13d9594-7b07-4063-844d-fc6fbba45d5a_2.png';
import o46 from '../src/image/dorothy_outfits/evanonearth_purple_tuxedo_suit_--ar_11_--v_6.1_e13d9594-7b07-4063-844d-fc6fbba45d5a_3.png';
import o47 from '../src/image/dorothy_outfits/evanonearth_red_lab_coat_--ar_11_--v_6.1_5a9b20df-a63c-40b8-b3ce-eaa5bac9749a_1.png';
import o48 from '../src/image/dorothy_outfits/evanonearth_red_lab_coat_--ar_11_--v_6.1_5a9b20df-a63c-40b8-b3ce-eaa5bac9749a_2.png';
import o49 from '../src/image/dorothy_outfits/evanonearth_red_tuxedo_suit_--ar_11_--v_6.1_3bc6129c-2456-47a7-91d5-b4c477bbcdb0_0.png';
import o50 from '../src/image/dorothy_outfits/evanonearth_yellow_assault_armor_--ar_11_--v_6.1_47b31cca-9c44-42e2-b675-251761128e40_0.png';
import o51 from '../src/image/dorothy_outfits/evanonearth_yellow_lab_coat_--ar_11_--v_6.1_8512d273-f307-4ffd-951f-e138f19d6f3a_3.png';
import o52 from '../src/image/dorothy_outfits/evanonearth_yellow_tuxedo_suit_--ar_11_--v_6.1_b4706863-ec47-44da-a888-790bd65a13f9_2.png';

export const DOROTHY_OUTFITS: readonly StaticImageData[] = [
  o01, o02, o03, o04, o05, o06, o07, o08, o09, o10, o11, o12, o13,
  o14, o15, o16, o17, o18, o19, o20, o21, o22, o23, o24, o25, o26,
  o27, o28, o29, o30, o31, o32, o33, o34, o35, o36, o37, o38, o39,
  o40, o41, o42, o43, o44, o45, o46, o47, o48, o49, o50, o51, o52,
];
