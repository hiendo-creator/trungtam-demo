// {
//   "rules": {
//     "status": {
//       ".read": "auth != null",
//       "$uid": {
//         ".write": "auth != null && auth.uid == $uid"
//       }
//     },
//     "viewingChildren": {
//       ".read": "auth != null",
//       "$childId": {
//         "$uid": {
//           ".write": "auth != null && auth.uid == $uid"
//         }
//       }
//     }
//   }
// }