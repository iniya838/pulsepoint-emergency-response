/*
 * PulsePoint — Emergency Response DSA Demonstration (C)
 * Compile: gcc -std=c11 -Wall -Wextra -pedantic emergency_dsa.c -o emergency_dsa
 * Run:     ./emergency_dsa
 *
 * Fictional classroom demo only. It is not a clinical triage or dispatch tool.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <ctype.h>

#define MAX_PATIENTS 100
#define QUEUE_CAPACITY MAX_PATIENTS
#define HEAP_CAPACITY MAX_PATIENTS
#define UNDO_CAPACITY MAX_PATIENTS
#define EMERGENCY_WARD_CAPACITY 4
#define HASH_BUCKETS 31
#define NAME_SIZE 64
#define NOTE_SIZE 120
#define HISTORY_SIZE 100
#define LOCATION_COUNT 6
#define INF 1000000

typedef enum { LOW = 1, MODERATE = 2, CRITICAL = 3 } Severity;
typedef enum { WAITING, IN_TREATMENT, IN_EMERGENCY_WARD, DISCHARGED, CANCELLED } PatientStatus;

typedef struct HistoryNode {
    char text[NOTE_SIZE];
    time_t created_at;
    struct HistoryNode *next;
} HistoryNode;

typedef struct {
    int id;
    char name[NAME_SIZE];
    int age;
    char description[NOTE_SIZE];
    Severity severity;
    int location;
    PatientStatus status;
    int active;
    time_t arrival;
    HistoryNode *history_head;
    HistoryNode *history_tail;
} Patient;

/* Circular FIFO queue: enqueue/dequeue are O(1). */
typedef struct {
    int data[QUEUE_CAPACITY];
    int front;
    int rear;
    int count;
} PatientQueue;

/* Binary max heap: higher severity first, earlier arrival breaks ties. */
typedef struct {
    int data[HEAP_CAPACITY];
    int size;
} PriorityQueue;

/* LIFO undo stack stores the patient index created by each registration. */
typedef struct {
    int patient_indices[UNDO_CAPACITY];
    int size;
} UndoStack;

typedef struct HashNode {
    int patient_id;
    int patient_index;
    struct HashNode *next;
} HashNode;

typedef struct {
    HashNode *buckets[HASH_BUCKETS];
} PatientHashTable;

static Patient patients[MAX_PATIENTS];
static int patient_count = 0;
static int next_patient_id = 1043;
static PatientQueue waiting_queue = {{0}, 0, 0, 0};
static PriorityQueue emergency_heap = {{0}, 0};
static UndoStack undo_stack = {{0}, 0};
static PatientHashTable records = {{0}};
static const char *locations[LOCATION_COUNT] = {
    "Central Junction", "North Gate", "Riverside", "Market Square",
    "City Hospital", "West End"
};

static const char *severity_name(Severity s) {
    switch (s) {
        case CRITICAL: return "Critical";
        case MODERATE: return "Moderate";
        default: return "Low";
    }
}

static const char *status_name(PatientStatus s) {
    switch (s) {
        case IN_TREATMENT: return "In treatment";
        case IN_EMERGENCY_WARD: return "Emergency ward";
        case DISCHARGED: return "Discharged";
        case CANCELLED: return "Cancelled";
        default: return "Waiting";
    }
}

static void trim_newline(char *s) {
    size_t n = strlen(s);
    if (n > 0 && s[n - 1] == '\n') s[n - 1] = '\0';
}

static void read_line(const char *prompt, char *out, size_t size) {
    printf("%s", prompt);
    if (!fgets(out, (int)size, stdin)) {
        out[0] = '\0';
        return;
    }
    trim_newline(out);
}

static int read_int(const char *prompt, int min, int max) {
    char line[64];
    char *end;
    long value;
    for (;;) {
        read_line(prompt, line, sizeof line);
        value = strtol(line, &end, 10);
        while (isspace((unsigned char)*end)) end++;
        if (line[0] != '\0' && *end == '\0' && value >= min && value <= max)
            return (int)value;
        printf("Enter a whole number from %d to %d.\n", min, max);
    }
}

/* ---------------------------- Queue ------------------------------------ */
static int queue_enqueue(PatientQueue *q, int patient_index) {
    if (q->count == QUEUE_CAPACITY) return 0;
    q->data[q->rear] = patient_index;
    q->rear = (q->rear + 1) % QUEUE_CAPACITY;
    q->count++;
    return 1;
}

static int queue_dequeue(PatientQueue *q) {
    if (q->count == 0) return -1;
    int value = q->data[q->front];
    q->front = (q->front + 1) % QUEUE_CAPACITY;
    q->count--;
    return value;
}

static void rebuild_waiting_queue(void) {
    waiting_queue.front = waiting_queue.rear = waiting_queue.count = 0;
    for (int i = 0; i < patient_count; i++)
        if (patients[i].active && patients[i].status == WAITING)
            (void)queue_enqueue(&waiting_queue, i);
}

/* ------------------------- Priority queue ------------------------------ */
static int higher_priority(int left, int right) {
    if (patients[left].severity != patients[right].severity)
        return patients[left].severity > patients[right].severity;
    return patients[left].arrival < patients[right].arrival;
}

static void heap_swap(int *a, int *b) {
    int t = *a; *a = *b; *b = t;
}

static int heap_push(PriorityQueue *q, int patient_index) {
    if (q->size == HEAP_CAPACITY) return 0;
    int i = q->size++;
    q->data[i] = patient_index;
    while (i > 0) {
        int parent = (i - 1) / 2;
        if (!higher_priority(q->data[i], q->data[parent])) break;
        heap_swap(&q->data[i], &q->data[parent]);
        i = parent;
    }
    return 1;
}

static int heap_pop(PriorityQueue *q) {
    if (q->size == 0) return -1;
    int result = q->data[0];
    q->data[0] = q->data[--q->size];
    int i = 0;
    for (;;) {
        int best = i, left = 2 * i + 1, right = left + 1;
        if (left < q->size && higher_priority(q->data[left], q->data[best])) best = left;
        if (right < q->size && higher_priority(q->data[right], q->data[best])) best = right;
        if (best == i) break;
        heap_swap(&q->data[i], &q->data[best]);
        i = best;
    }
    return result;
}

static void rebuild_heap(void) {
    emergency_heap.size = 0;
    for (int i = 0; i < patient_count; i++)
        if (patients[i].active && patients[i].status == WAITING)
            (void)heap_push(&emergency_heap, i);
}

/* ----------------------------- Stack ----------------------------------- */
static int stack_push(UndoStack *s, int patient_index) {
    if (s->size == UNDO_CAPACITY) return 0;
    s->patient_indices[s->size++] = patient_index;
    return 1;
}

static int stack_pop(UndoStack *s) {
    return s->size ? s->patient_indices[--s->size] : -1;
}

/* --------------------------- Hash table -------------------------------- */
static unsigned hash_id(int id) {
    return (unsigned)id % HASH_BUCKETS;
}

static void hash_insert(PatientHashTable *table, int patient_id, int patient_index) {
    unsigned bucket = hash_id(patient_id);
    HashNode *node = malloc(sizeof *node);
    if (!node) return;
    node->patient_id = patient_id;
    node->patient_index = patient_index;
    node->next = table->buckets[bucket];
    table->buckets[bucket] = node;
}

static int hash_find(const PatientHashTable *table, int patient_id) {
    for (HashNode *n = table->buckets[hash_id(patient_id)]; n; n = n->next)
        if (n->patient_id == patient_id && patients[n->patient_index].active)
            return n->patient_index;
    return -1;
}

/* -------------------------- Linked history ----------------------------- */
static void history_append(Patient *p, const char *text) {
    HistoryNode *node = malloc(sizeof *node);
    if (!node) return;
    snprintf(node->text, sizeof node->text, "%s", text);
    node->created_at = time(NULL);
    node->next = NULL;
    if (!p->history_head) p->history_head = node;
    else p->history_tail->next = node;
    p->history_tail = node;
}

static void history_free(HistoryNode *node) {
    while (node) {
        HistoryNode *next = node->next;
        free(node);
        node = next;
    }
}

static void show_history(const Patient *p) {
    const HistoryNode *node = p->history_head;
    int position = 1;
    if (!node) {
        puts("  No history events.");
        return;
    }
    while (node) {
        char when[32];
        struct tm *tm_info = localtime(&node->created_at);
        if (tm_info) strftime(when, sizeof when, "%I:%M %p", tm_info);
        else snprintf(when, sizeof when, "time unavailable");
        printf("  %d. [%s] %s\n", position++, when, node->text);
        node = node->next;
    }
}

/* ------------------------- Weighted graph ------------------------------ */
static void build_road_graph(int graph[LOCATION_COUNT][LOCATION_COUNT]) {
    for (int i = 0; i < LOCATION_COUNT; i++)
        for (int j = 0; j < LOCATION_COUNT; j++) graph[i][j] = (i == j) ? 0 : INF;
#define ROAD(a,b,w) do { graph[(a)][(b)] = (w); graph[(b)][(a)] = (w); } while (0)
    ROAD(0, 1, 4); ROAD(0, 2, 3); ROAD(0, 3, 2); ROAD(1, 3, 3);
    ROAD(2, 5, 4); ROAD(3, 5, 3); ROAD(1, 4, 5); ROAD(2, 4, 2);
    ROAD(3, 4, 4); ROAD(5, 4, 5);
#undef ROAD
}

/* Dijkstra with a simple minimum-distance scan: O(V^2) for this small graph. */
static int dijkstra(int graph[LOCATION_COUNT][LOCATION_COUNT], int start, int end,
                    int distance[LOCATION_COUNT], int previous[LOCATION_COUNT]) {
    int visited[LOCATION_COUNT] = {0};
    for (int i = 0; i < LOCATION_COUNT; i++) {
        distance[i] = INF;
        previous[i] = -1;
    }
    distance[start] = 0;
    for (int step = 0; step < LOCATION_COUNT; step++) {
        int u = -1;
        for (int i = 0; i < LOCATION_COUNT; i++)
            if (!visited[i] && (u == -1 || distance[i] < distance[u])) u = i;
        if (u == -1 || distance[u] == INF) break;
        visited[u] = 1;
        if (u == end) break;
        for (int v = 0; v < LOCATION_COUNT; v++) {
            if (!visited[v] && graph[u][v] < INF && distance[u] + graph[u][v] < distance[v]) {
                distance[v] = distance[u] + graph[u][v];
                previous[v] = u;
            }
        }
    }
    return distance[end] != INF;
}

static void show_route(void) {
    int graph[LOCATION_COUNT][LOCATION_COUNT], distance[LOCATION_COUNT], previous[LOCATION_COUNT];
    int reverse[LOCATION_COUNT], length = 0;
    puts("\nLocations:");
    for (int i = 0; i < LOCATION_COUNT; i++) printf("  %d. %s\n", i + 1, locations[i]);
    int start = read_int("Start location number: ", 1, LOCATION_COUNT) - 1;
    int end = read_int("Destination number: ", 1, LOCATION_COUNT) - 1;
    build_road_graph(graph);
    if (!dijkstra(graph, start, end, distance, previous)) {
        puts("No route found.");
        return;
    }
    for (int at = end; at != -1; at = previous[at]) reverse[length++] = at;
    printf("Shortest route (%d km): ", distance[end]);
    for (int i = length - 1; i >= 0; i--) printf("%s%s", locations[reverse[i]], i ? " -> " : "\n");
}

/* ------------------------- Application UI ------------------------------ */
static void print_patient(const Patient *p) {
    printf("ER-%d | %-20s | age %d | %-8s | %-13s | %s\n",
           p->id, p->name, p->age, severity_name(p->severity),
           status_name(p->status), locations[p->location]);
}

static int register_patient(void) {
    char name[NAME_SIZE], description[NOTE_SIZE];
    if (patient_count >= MAX_PATIENTS) {
        puts("Patient storage is full.");
        return 0;
    }
    read_line("Patient name: ", name, sizeof name);
    if (name[0] == '\0') {
        puts("Name cannot be empty.");
        return 0;
    }
    int age = read_int("Age: ", 0, 120);
    read_line("Emergency description: ", description, sizeof description);
    if (description[0] == '\0') snprintf(description, sizeof description, "Not specified");
    puts("Severity: 1. Low  2. Moderate  3. Critical");
    Severity severity = (Severity)read_int("Triage category: ", 1, 3);
    puts("Arrival location:");
    for (int i = 0; i < LOCATION_COUNT; i++) printf("  %d. %s\n", i + 1, locations[i]);
    int location = read_int("Location number: ", 1, LOCATION_COUNT) - 1;

    int index = patient_count++;
    Patient *p = &patients[index];
    memset(p, 0, sizeof *p);
    p->id = next_patient_id++;
    snprintf(p->name, sizeof p->name, "%s", name);
    snprintf(p->description, sizeof p->description, "%s", description);
    p->age = age;
    p->severity = severity;
    p->location = location;
    p->status = WAITING;
    p->active = 1;
    p->arrival = time(NULL);
    char event[NOTE_SIZE];
    snprintf(event, sizeof event, "Registered: %s", description);
    history_append(p, event);
    (void)queue_enqueue(&waiting_queue, index);
    (void)heap_push(&emergency_heap, index);
    (void)stack_push(&undo_stack, index);
    hash_insert(&records, p->id, index);
    printf("\nPatient registered: ER-%d\n", p->id);
    return 1;
}

static void show_waiting_queue(void) {
    puts("\n--- FIFO patient waiting list ---");
    int shown = 0;
    for (int n = 0, pos = waiting_queue.front; n < waiting_queue.count; n++, pos = (pos + 1) % QUEUE_CAPACITY) {
        int index = waiting_queue.data[pos];
        if (patients[index].active && patients[index].status == WAITING) {
            printf("%2d. ", ++shown);
            print_patient(&patients[index]);
        }
    }
    if (!shown) puts("Queue is empty.");
}

static int emergency_ward_occupancy(void) {
    int count = 0;
    for (int i = 0; i < patient_count; i++)
        if (patients[i].active && patients[i].status == IN_EMERGENCY_WARD) count++;
    return count;
}

static void start_next_fifo(void) {
    for (int i = 0; i < patient_count; i++) {
        if (patients[i].active && patients[i].status == WAITING && patients[i].severity == CRITICAL) {
            puts("A Critical case is waiting. Handle it from the priority queue first (option 5).");
            return;
        }
    }
    int index;
    while ((index = queue_dequeue(&waiting_queue)) != -1) {
        Patient *p = &patients[index];
        if (p->active && p->status == WAITING) {
            p->status = IN_TREATMENT;
            history_append(p, "Treatment started from FIFO queue");
            printf("Started treatment for ER-%d (%s).\n", p->id, p->name);
            return;
        }
    }
    puts("No waiting patient is available.");
}

static void show_priority_queue(void) {
    PriorityQueue copy = emergency_heap;
    int shown = 0, index;
    puts("\n--- Triage order (binary max heap) ---");
    while ((index = heap_pop(&copy)) != -1) {
        Patient *p = &patients[index];
        if (p->active && p->status == WAITING) {
            printf("%2d. ", ++shown);
            print_patient(p);
        }
    }
    if (!shown) puts("No waiting emergencies.");
}

static void treat_highest_priority(void) {
    int index;
    while ((index = heap_pop(&emergency_heap)) != -1) {
        Patient *p = &patients[index];
        if (p->active && p->status == WAITING) {
            if (p->severity == CRITICAL && emergency_ward_occupancy() >= EMERGENCY_WARD_CAPACITY) {
                (void)heap_push(&emergency_heap, index);
                puts("Emergency ward is full. Transfer or discharge a ward patient before admitting another Critical case.");
                return;
            }
            p->status = p->severity == CRITICAL ? IN_EMERGENCY_WARD : IN_TREATMENT;
            if (p->status == IN_EMERGENCY_WARD) {
                history_append(p, "Admitted to emergency ward from priority queue");
                printf("Highest-priority case ER-%d (%s) admitted to the emergency ward.\n", p->id, p->name);
            } else {
                history_append(p, "Treatment started from severity priority queue");
                printf("Highest-priority case ER-%d (%s, %s) moved into general treatment.\n",
                       p->id, p->name, severity_name(p->severity));
            }
            return;
        }
    }
    puts("No waiting emergency is available.");
}

static void show_emergency_ward(void) {
    int occupied = emergency_ward_occupancy();
    printf("\n--- Emergency ward: %d/%d beds occupied ---\n", occupied, EMERGENCY_WARD_CAPACITY);
    int found = 0;
    for (int i = 0; i < patient_count; i++) {
        if (patients[i].active && patients[i].status == IN_EMERGENCY_WARD) {
            print_patient(&patients[i]);
            found++;
        }
    }
    if (!found) puts("No patients in the simulated emergency ward.");
    printf("%d bed(s) available.\n", EMERGENCY_WARD_CAPACITY - occupied);
}

static void find_patient(void) {
    int id = read_int("Enter patient number (example 1043): ", 1, 999999);
    int index = hash_find(&records, id);
    if (index < 0) {
        printf("No active record found for ER-%d.\n", id);
        return;
    }
    Patient *p = &patients[index];
    puts("\n--- Patient record (hash table lookup) ---");
    print_patient(p);
    printf("Description: %s\nHistory (linked list, chronological):\n", p->description);
    show_history(p);
}

static void discharge_patient(void) {
    int id = read_int("Patient number to discharge: ", 1, 999999);
    int index = hash_find(&records, id);
    if (index < 0) {
        printf("No active record found for ER-%d.\n", id);
        return;
    }
    Patient *p = &patients[index];
    if (p->status != IN_TREATMENT) {
        puts("Only a patient marked 'In treatment' can be discharged in this demo.");
        return;
    }
    p->status = DISCHARGED;
    history_append(p, "Discharged in classroom demonstration");
    printf("ER-%d marked as discharged.\n", p->id);
}

static void undo_last_registration(void) {
    int index = stack_pop(&undo_stack);
    if (index < 0) {
        puts("Nothing to undo.");
        return;
    }
    Patient *p = &patients[index];
    if (!p->active || p->status != WAITING) {
        puts("The latest registration is no longer waiting, so it cannot be undone here.");
        return;
    }
    p->active = 0;
    p->status = CANCELLED;
    history_append(p, "Registration reversed with undo stack");
    rebuild_waiting_queue();
    rebuild_heap();
    printf("Registration ER-%d was undone (LIFO).\n", p->id);
}

static void show_all_patients(void) {
    int shown = 0;
    puts("\n--- All patient records ---");
    for (int i = 0; i < patient_count; i++) {
        if (patients[i].active) {
            print_patient(&patients[i]);
            shown++;
        }
    }
    if (!shown) puts("No patient records yet.");
}

static void print_menu(void) {
    puts("\n===============================================");
    puts(" PulsePoint | Emergency Response DSA (C demo)");
    puts("===============================================");
    puts("1. Register patient      (Queue + Heap + Hash + List)");
    puts("2. View FIFO waiting list (Queue)");
    puts("3. Start next FIFO case   (Queue dequeue)");
    puts("4. View triage order      (Priority queue / heap)");
    puts("5. Treat highest priority (Heap pop)");
    puts("6. Find patient & history (Hash table + Linked list)");
    puts("7. Find shortest road route (Graph + Dijkstra)");
    puts("8. Discharge patient      (History update)");
    puts("9. Undo latest registration (Stack / LIFO)");
    puts("10. Show all patients");
    puts("11. Show emergency ward");
    puts("0. Exit");
}

static void cleanup(void) {
    for (int i = 0; i < patient_count; i++) history_free(patients[i].history_head);
    for (int i = 0; i < HASH_BUCKETS; i++) {
        HashNode *node = records.buckets[i];
        while (node) {
            HashNode *next = node->next;
            free(node);
            node = next;
        }
    }
}

int main(void) {
    int choice;
    puts("Fictional classroom prototype — not for real medical decisions.");
    do {
        print_menu();
        choice = read_int("Choose an option: ", 0, 11);
        switch (choice) {
            case 1: register_patient(); break;
            case 2: show_waiting_queue(); break;
            case 3: start_next_fifo(); break;
            case 4: show_priority_queue(); break;
            case 5: treat_highest_priority(); break;
            case 6: find_patient(); break;
            case 7: show_route(); break;
            case 8: discharge_patient(); break;
            case 9: undo_last_registration(); break;
            case 10: show_all_patients(); break;
            case 11: show_emergency_ward(); break;
            case 0: puts("Goodbye."); break;
        }
    } while (choice != 0);
    cleanup();
    return 0;
}
