import re

with open('app/assets/js/firebase/service.js', 'r') as f:
    content = f.read()

new_methods = """
    // Step 4 — UNIVERSAL REALTIME SYNC ENGINE
    startRealtimeSync: function() {
      console.log('[VERDE OS] Initializing Universal Realtime Sync Engine...');
      
      var collections = [
        { key: 'verde_os_notifications', coll: 'notifications' },
        { key: 'verde_os_crm_leads', coll: 'crm_leads' },
        { key: 'verde_os_crm_clients', coll: 'crm_clients' },
        { key: 'verde_os_crm_proposals', coll: 'crm_proposals' },
        { key: 'verde_os_tasks', coll: 'tasks' },
        { key: 'verde_os_finance_transactions', coll: 'finance_invoices' },
        { key: 'verde_os_team_employees', coll: 'team_employees' },
        { key: 'verde_os_team_attendance', coll: 'team_attendance' },
        { key: 'verde_os_team_leaves', coll: 'team_leaves' },
        { key: 'verde_os_team_payroll', coll: 'finance_payroll' },
        { key: 'verde_os_marketing', coll: 'marketing_campaigns' },
        { key: 'verde_os_meetings', coll: 'meetings' },
        { key: 'verde_os_reports', coll: 'reports' }
      ];

      var originalSetItem = localStorage.setItem;
      var isSyncing = false;

      // 1. Listen for Firestore changes and sync DOWN to localStorage
      collections.forEach(function(mod) {
        if (!window.verdeFirestore) return;
        
        window.verdeFirestore.collection(mod.coll).onSnapshot(function(snapshot) {
          isSyncing = true;
          var items = [];
          snapshot.forEach(function(doc) { items.push(doc.data()); });
          
          // Apply to local storage
          originalSetItem.call(localStorage, mod.key, JSON.stringify(items));
          
          isSyncing = false;
        }, function(error) {
          console.error('[VERDE OS] Sync DOWN failed for ' + mod.coll, error);
        });
      });

      // 2. Intercept localStorage writes and sync UP to Firestore
      localStorage.setItem = function(key, value) {
        originalSetItem.call(localStorage, key, value);
        
        if (isSyncing) return; // Ignore writes triggered by Firestore snapshots
        
        var mod = collections.filter(function(c) { return c.key === key; })[0];
        if (mod && window.verdeFirestore) {
          try {
            var items = JSON.parse(value);
            if (Array.isArray(items)) {
              var batch = window.verdeFirestore.batch();
              items.forEach(function(item) {
                if (!item.id) return;
                var docRef = window.verdeFirestore.collection(mod.coll).doc(item.id);
                if (item.isDeleted) {
                  batch.delete(docRef);
                } else {
                  batch.set(docRef, item, { merge: true });
                }
              });
              
              batch.commit().catch(function(e) {
                console.error('[VERDE OS] Sync UP failed for ' + key, e);
              });
            }
          } catch(e) {
            console.error('[VERDE OS] Sync UP parsing error', e);
          }
        }
      };
    }
"""

pattern = re.compile(r'  };\n}\)\(\);', re.MULTILINE)
new_content = pattern.sub(new_methods + r'  };' + '\n})();', content)

with open('app/assets/js/firebase/service.js', 'w') as f:
    f.write(new_content)

print("Updated service.js with startRealtimeSync")
