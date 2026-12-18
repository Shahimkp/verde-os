import re

with open('app/assets/js/firebase/service.js', 'r') as f:
    content = f.read()

# Append migrateAllModules and verifyAllModules to VerdeFirebaseService object
new_methods = """
    // Step 3 — UNIVERSAL MIGRATION UTILITY
    migrateAllModules: function() {
      return new Promise(function(resolve, reject) {
        console.log('[VERDE OS] Starting Universal Migration to Firestore...');
        if (!window.verdeFirestore) return reject("Firestore not initialized");

        var modulesToMigrate = [
          { key: 'verde_os_notifications', coll: 'notifications' },
          { key: 'verde_os_crm_leads', coll: 'crm_leads' },
          { key: 'verde_os_crm_clients', coll: 'crm_clients' },
          { key: 'verde_os_crm_proposals', coll: 'crm_proposals' },
          { key: 'verde_os_tasks', coll: 'tasks' },
          { key: 'verde_os_finance_invoices', coll: 'finance_invoices' },
          { key: 'verde_os_finance_expenses', coll: 'finance_expenses' },
          { key: 'verde_os_team_payroll', coll: 'finance_payroll' },
          { key: 'verde_os_team_employees', coll: 'team_employees' },
          { key: 'verde_os_team_attendance', coll: 'team_attendance' },
          { key: 'verde_os_team_leaves', coll: 'team_leaves' },
          { key: 'verde_os_marketing_campaigns', coll: 'marketing_campaigns' },
          { key: 'verde_os_meetings', coll: 'meetings' },
          { key: 'verde_os_reports', coll: 'reports' }
        ];

        var promises = modulesToMigrate.map(function(mod) {
          return new Promise(function(res) {
            var raw = localStorage.getItem(mod.key);
            var items = [];
            try { if (raw) items = JSON.parse(raw); } catch(e) {}
            
            if (!items || !items.length) {
              console.log('[VERDE OS] Skipping ' + mod.coll + ': No local data.');
              return res({ coll: mod.coll, total: 0, migrated: 0 });
            }

            var batch = window.verdeFirestore.batch();
            var migrated = 0;

            items.forEach(function(item) {
              if (!item.id) return;
              var docRef = window.verdeFirestore.collection(mod.coll).doc(item.id);
              var data = Object.assign({}, item);
              data.migratedAt = firebase.firestore.FieldValue.serverTimestamp();
              batch.set(docRef, data, { merge: true });
              migrated++;
            });

            batch.commit().then(function() {
              console.log('[VERDE OS] Migrated ' + migrated + ' items to ' + mod.coll);
              res({ coll: mod.coll, total: items.length, migrated: migrated });
            }).catch(function(e) {
              console.error('[VERDE OS] Failed to migrate ' + mod.coll, e);
              res({ coll: mod.coll, total: items.length, migrated: 0, error: e });
            });
          });
        });

        Promise.all(promises).then(function(results) {
          console.log('[VERDE OS] UNIVERSAL MIGRATION COMPLETE.', results);
          resolve(results);
        });
      });
    },

    verifyAllModules: function() {
      return new Promise(function(resolve, reject) {
        console.log('[VERDE OS] Verifying Universal Migration...');
        if (!window.verdeFirestore) return reject("Firestore not initialized");

        var modulesToMigrate = [
          { key: 'verde_os_notifications', coll: 'notifications' },
          { key: 'verde_os_crm_leads', coll: 'crm_leads' },
          { key: 'verde_os_crm_clients', coll: 'crm_clients' },
          { key: 'verde_os_crm_proposals', coll: 'crm_proposals' },
          { key: 'verde_os_tasks', coll: 'tasks' },
          { key: 'verde_os_finance_invoices', coll: 'finance_invoices' },
          { key: 'verde_os_finance_expenses', coll: 'finance_expenses' },
          { key: 'verde_os_team_payroll', coll: 'finance_payroll' },
          { key: 'verde_os_team_employees', coll: 'team_employees' },
          { key: 'verde_os_team_attendance', coll: 'team_attendance' },
          { key: 'verde_os_team_leaves', coll: 'team_leaves' },
          { key: 'verde_os_marketing_campaigns', coll: 'marketing_campaigns' },
          { key: 'verde_os_meetings', coll: 'meetings' },
          { key: 'verde_os_reports', coll: 'reports' }
        ];

        var promises = modulesToMigrate.map(function(mod) {
          return new Promise(function(res) {
            var raw = localStorage.getItem(mod.key);
            var localItems = [];
            try { if (raw) localItems = JSON.parse(raw); } catch(e) {}

            window.verdeFirestore.collection(mod.coll).get().then(function(snapshot) {
              var firestoreCount = snapshot.size;
              res({ coll: mod.coll, localCount: localItems.length, firestoreCount: firestoreCount, match: localItems.length === firestoreCount });
            }).catch(function(e) {
              res({ coll: mod.coll, error: e, match: false });
            });
          });
        });

        Promise.all(promises).then(function(results) {
          console.table(results);
          resolve(results);
        });
      });
    }
"""

# Insert before the last closing brace and parenthesis of the IIFE
# The file ends with:
#   };
# })();
pattern = re.compile(r'  };\n}\)\(\);', re.MULTILINE)
new_content = pattern.sub(new_methods + r'  };' + '\n})();', content)

with open('app/assets/js/firebase/service.js', 'w') as f:
    f.write(new_content)

print("Updated service.js with migrateAllModules and verifyAllModules")
